"""Run the task against a model served on this machine (Ollama, mlx_lm.server, ...).

    bash tests/publish-dataset.sh prep        # stages dataset/.staging/entities.csv
    uvx --with kaggle-benchmarks python run_local.py qwen3:30b-a3b
    uvx --with kaggle-benchmarks python run_local.py <model> --base http://localhost:8080/v1

The Kaggle library always calls <MODEL_PROXY_URL>/openapi/..., so this starts a
small forwarder on a free local port that sends /openapi/* to the server's own
OpenAI-style address. A local run writes a .run.json into the current folder;
it does not appear on Kaggle, which only records runs on the models it hosts.
"""
import argparse
import http.server
import json
import os
import pathlib
import runpy
import threading
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]

ap = argparse.ArgumentParser()
ap.add_argument("model")
ap.add_argument("--base", default="http://localhost:11434/v1", help="OpenAI-style base URL of the local server")
ap.add_argument("--csv", default=str(ROOT / "dataset" / ".staging" / "entities.csv"))
ap.add_argument("--task", default=str(HERE / "task.py"), help="task file to run; the sibling folders hold the other tasks")
args = ap.parse_args()


class Forward(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("content-length", 0)))
        # the library sends temperature and seed as null, which mlx_lm.server rejects: leave unset fields out
        body = json.dumps({k: v for k, v in json.loads(body).items() if v is not None}).encode()
        req = urllib.request.Request(
            args.base + self.path.removeprefix("/openapi"), data=body,
            headers={"content-type": "application/json", "authorization": "Bearer local"})
        try:
            with urllib.request.urlopen(req, timeout=900) as r:
                status, out = r.status, r.read()
        except urllib.error.HTTPError as e:
            status, out = e.code, e.read()
            print("local server refused the request:", status, out[:300], "sent keys:", sorted(json.loads(body)))
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(out)))
        self.end_headers()
        self.wfile.write(out)

    def log_message(self, *a):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Forward)
threading.Thread(target=server.serve_forever, daemon=True).start()

os.environ.update({
    "MODEL_PROXY_URL": f"http://127.0.0.1:{server.server_port}",
    "MODEL_PROXY_API_KEY": "local",
    "LLM_DEFAULT": args.model,
    "LLMS_AVAILABLE": args.model,
    "ENTITIES_CSV": args.csv,
})
runpy.run_path(args.task, run_name="__main__")

for f in sorted(pathlib.Path.cwd().glob("*.run.json"), key=lambda p: p.stat().st_mtime)[-1:]:
    print(args.model, json.load(open(f))["results"])
