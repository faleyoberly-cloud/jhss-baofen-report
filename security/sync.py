"""Keep standalone uploads self-contained. Only the marked shared sections are generated."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
API = ROOT / "edge-functions/api"
SEC = ROOT / "security"
START = "// BEGIN EDGE ACCESS CHECKS"
END = "// END EDGE ACCESS CHECKS"
def sync(check=False):
    common = (SEC/"edge-common.js").read_text()
    limits = (SEC/"limits.js").read_text()
    def save(path, text):
        if check:
            assert path.read_text() == text, f"run python3 security/sync.py ({path})"
        else:
            path.parent.mkdir(exist_ok=True)
            path.write_text(text)
    for name in ("cloud-state", "middle-platform-sync", "share-plan"):
        file = API / (name+".js")
        original = file.read_text()
        code = common + (limits if name=="share-plan" else "")
        save(file, original[:original.index(START)] + START+"\n"+code+END+original.split(END,1)[1])
    cloud = (API/"cloud-state.js").read_text()
    head = cloud[:cloud.index(START)]
    store = cloud[cloud.index("function getStrongStore"):cloud.index("// Stable prefix")]
    presets = cloud[cloud.index("const EDGE_RULE_PRESETS"):cloud.index("// BEGIN SHARED STATE MODEL")]
    auth = head + common + limits + store + presets + (SEC/"auth.js").read_text()
    for name in ("auth", "auth/login", "auth/logout", "auth/me"):
        save(API/(name+".js"), auth)
if __name__ == "__main__":
    sync()
