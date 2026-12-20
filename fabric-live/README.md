# Fabric Live · 실시간 옷감 분류

웹 브라우저에서 카메라를 켜면 화면 중앙의 옷감을 실시간으로 분석해 소재를 추정합니다. 현재 모델의 분류 항목은 **면 계열(면·면 혼방), 데님, 폴리에스터, 실크, 울**입니다.

## 실행 방법

Windows와 Python 3.12에서 확인했습니다. GitHub에서 저장소를 내려받아 압축을 푼 뒤, `app.py`가 있는 폴더에서 PowerShell을 엽니다. `five-classes/fabric.pt` 모델 파일이 저장소에 포함되어 있어야 합니다.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python.exe -m pip install Flask Pillow
.\.venv\Scripts\python.exe app.py --weights .\five-classes\fabric.pt
```

1. 서버가 실행되면 같은 PC의 브라우저에서 [http://localhost:5000](http://localhost:5000)을 엽니다.
2. **카메라 시작**을 누르고 브라우저의 카메라 접근을 허용합니다. 노트북 내장 카메라나 USB 웹캠으로 확인할 수 있습니다.
3. 옷 한 벌의 원단이 중앙 사각형을 채우도록 비춥니다. 원단이 흐릿하면 카메라를 조금 뒤로 뺍니다.
4. 테스트가 끝나면 PowerShell에서 `Ctrl+C`를 눌러 서버를 종료합니다.

휴대폰에서 확인하려면 Flask를 켜둔 상태로 휴대폰이 접속할 수 있는 HTTPS 주소를 엽니다. 개발 시에는 Tailscale Serve를 사용했습니다.

## 데이터셋 출처

학습에는 Rahman 외 연구진이 Mendeley Data에 공개한 **TextileClass-7: Dataset for Fabric Material Classification**을 사용했습니다. 제공된 `train`, `valid`, `test` 구분을 사용했고, Cotton과 Cotton Mixed를 **면 계열**로 합쳤습니다. Silk와 Wool은 포함하고 Viscose는 제외했습니다.

- 데이터셋 및 다운로드 · [TextileClass-7, Mendeley Data](https://data.mendeley.com/datasets/m2h53zr39s/1)
- DOI · [10.17632/m2h53zr39s.1](https://doi.org/10.17632/m2h53zr39s.1)
- 라이선스 · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
