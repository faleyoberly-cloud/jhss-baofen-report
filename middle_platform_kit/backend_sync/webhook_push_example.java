package com.jhpy.teach.evaluation.integration;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

/**
 * 中台测评工单批阅完成 -> 保分报告系统实时推送客户端（Spring Boot Java 17+ 示例）
 * ----------------------------------------------------------------------------
 * 触发时机：中台测评工单 reviewStatus 变更为 COMPLETED（含争议改分重新提交）时异步调用。
 * 说明：中台侧只需做轻量前置判断（高中私塾 + 高三 + 阶段考），月份白名单（默认仅 2026-12，后续月份可动态勾选）
 *       由保分系统统一校验，无需中台频繁改代码发版！
 */
@Service
class BaofenGuaranteeWebhookClient {
    private static final Logger log = LoggerFactory.getLogger(BaofenGuaranteeWebhookClient.class);

    public static final String PRODUCT_LINE_HIGH_SCHOOL_SISHU = "350848578677248000";
    public static final String GRADE_SENIOR_3 = "910000000000000002";
    public static final String EVALUATION_TYPE_STAGE = "STAGE";

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Value("${baofen.webhook.url:http://baofen-service:8765/api/middle-platform/work-order-graded}")
    private String webhookUrl;

    @Value("${baofen.webhook.secret:}")
    private String webhookSecret;

    @Value("${baofen.webhook.token:}")
    private String apiToken;

    /** 快速前置过滤，避免无关工单产生网络开销 */
    public boolean shouldPush(String productLineId, String gradeId, String evaluationType, String reviewStatus) {
        return PRODUCT_LINE_HIGH_SCHOOL_SISHU.equals(productLineId)
                && GRADE_SENIOR_3.equals(gradeId)
                && EVALUATION_TYPE_STAGE.equalsIgnoreCase(evaluationType)
                && "COMPLETED".equalsIgnoreCase(reviewStatus);
    }

    /** 异步推送（建议接入 RocketMQ / Kafka 或 @Async + 失败重试表，保分接口天然按 workOrderId 幂等） */
    @Async
    public CompletableFuture<Void> pushCompletedWorkOrder(Map<String, Object> payload) {
        try {
            if ((webhookSecret == null || webhookSecret.isBlank()) && (apiToken == null || apiToken.isBlank())) {
                throw new IllegalStateException("Missing Baofen webhook credentials");
            }
            String rawJson = objectMapper.writeValueAsString(payload);
            String timestamp = String.valueOf(Instant.now().getEpochSecond());

            HttpRequest.Builder req = HttpRequest.newBuilder()
                    .uri(URI.create(webhookUrl))
                    .timeout(Duration.ofSeconds(10))
                    .header("Content-Type", "application/json; charset=utf-8")
                    .header("X-JHSS-Timestamp", timestamp);

            if (webhookSecret != null && !webhookSecret.isBlank()) {
                req.header("X-JHSS-Signature", hmacSha256Hex(webhookSecret, timestamp + "." + rawJson));
            } else if (apiToken != null && !apiToken.isBlank()) {
                req.header("Authorization", "Bearer " + apiToken);
            }

            HttpResponse<String> resp = httpClient.send(
                    req.POST(HttpRequest.BodyPublishers.ofString(rawJson, StandardCharsets.UTF_8)).build(),
                    HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8)
            );
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                throw new IllegalStateException("Baofen sync returned HTTP " + resp.statusCode());
            }
            log.info("[BaofenWebhook] Sync completed with HTTP {}", resp.statusCode());
            return CompletableFuture.completedFuture(null);
        } catch (Exception ex) {
            if (ex instanceof InterruptedException) Thread.currentThread().interrupt();
            // The calling queue should retry transient failures with a fresh timestamp.
            return CompletableFuture.failedFuture(ex);
        }
    }

    private static String hmacSha256Hex(String secret, String message) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal(message.getBytes(StandardCharsets.UTF_8)));
    }
}
