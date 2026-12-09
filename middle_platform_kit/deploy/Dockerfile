FROM python:3.11-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 JHSS_RUNTIME_DIR=/app/runtime
COPY middle_platform_kit/deploy/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt \
    && groupadd --system baofen \
    && useradd --system --gid baofen baofen \
    && install -d -o baofen -g baofen -m 0700 /app/runtime
COPY *.py ./
COPY static/ ./static/
COPY data/papers.json data/rules.json data/syllabuses.json data/tags.json ./data/
USER baofen
EXPOSE 8765
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8765", "--workers", "1"]
