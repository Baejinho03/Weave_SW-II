import argparse
from io import BytesIO
from pathlib import Path
from threading import Lock

import torch
from flask import Flask, jsonify, render_template, request
from PIL import Image, UnidentifiedImageError

from model import CLASS_LABELS, IMAGE_SIZE, FabricModel, build_transform


BASE = Path(__file__).resolve().parent


def create_app(weights_path=BASE / "artifacts" / "fabric.pt"):
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 512 * 1024
    weights = torch.load(weights_path, map_location="cpu", weights_only=True)
    classes = weights["classes"]
    if len(classes) < 2 or len(set(classes)) != len(classes) or not set(classes) <= CLASS_LABELS.keys():
        raise ValueError("모델의 소재 순서와 프로젝트의 소재 목록이 다릅니다.")
    transform = build_transform(weights.get("image_size", IMAGE_SIZE))
    model = FabricModel(classes=classes).eval()
    model.load_state_dict(weights["state_dict"])
    inference_lock = Lock()

    @app.get("/")
    def index():
        return render_template("index.html")

    @app.errorhandler(413)
    def oversized(_error):
        return jsonify(error="전송한 이미지가 너무 큽니다."), 413

    @app.post("/api/predict")
    def predict():
        if request.mimetype != "image/jpeg":
            return jsonify(error="JPEG 프레임을 보내 주세요."), 415
        try:
            with Image.open(BytesIO(request.get_data()), formats=["JPEG"]) as image:
                if min(image.size) < 64 or max(image.size) > 768:
                    return jsonify(error="프레임 크기는 64~768픽셀이어야 합니다."), 400
                frame = transform(image.convert("RGB")).unsqueeze(0)
        except (UnidentifiedImageError, Image.DecompressionBombError, OSError):
            return jsonify(error="이미지를 읽을 수 없습니다."), 400

        if not inference_lock.acquire(blocking=False):
            return jsonify(error="다른 프레임 분석 중입니다."), 503
        try:
            with torch.inference_mode():
                probabilities = model(frame).softmax(dim=1)[0]
                scores, indices = probabilities.topk(2)
        finally:
            inference_lock.release()
        candidates = [
            {"label": CLASS_LABELS[classes[index]], "score": score}
            for score, index in zip(scores.tolist(), indices.tolist())
        ]
        return jsonify(label=candidates[0]["label"], score=candidates[0]["score"], candidates=candidates)

    return app


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="실시간 옷감 분류 서버")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", default=5000, type=int)
    parser.add_argument("--weights", default=BASE / "artifacts" / "fabric.pt", type=Path)
    parser.add_argument("--cert")
    parser.add_argument("--key")
    args = parser.parse_args()
    if bool(args.cert) != bool(args.key):
        parser.error("--cert와 --key는 함께 지정해야 합니다.")
    torch.set_num_threads(4)
    tls = (args.cert, args.key) if args.cert else None
    create_app(args.weights).run(host=args.host, port=args.port, ssl_context=tls)
