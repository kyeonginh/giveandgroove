# Screen 전용 마을 원본

기존 마을 좌표계는 1600×900으로 유지한다. 지형은 같은 카메라로 3배 렌더링하고 트리는 좌표 (710, 250)부터 190×260 영역을 따로 저장한다. 건물은 admissions.js 순서로 10열에 배치하며 한 칸은 256×256이다. 색상이나 순서를 바꾸면 건물 두 장을 함께 갱신한다. 길과 조명은 기존 좌표를 공유한다.

저장소 루트에서 Blender 4.3, NumPy, Pillow, Open Image Denoise의 oidnDenoise 실행 파일을 사용한다. Blender의 Python에서도 NumPy와 Pillow를 불러올 수 있어야 한다. 중간 산출물은 임시 폴더에 두고 배포할 WebP 다섯 장만 docs/village/town/layers/projection에 쓴다.

```sh
set -e
out=$(mktemp -d)
mkdir "$out/tiles"
study=design/town-study
export TOWN_INTERACTIVE_LAYERS=1 TOWN_AUDIENCE=400 TOWN_NIGHT_STUDY=festival

TOWN_RENDER_DIR="$out" TOWN_STUDY_SAMPLES=6 blender -b --python-exit-code 1 -P "$study/projection/landscape.py"
python "$study/projection/denoise.py" "$out"
python "$study/projection/pack.py" terrain "$out"

TOWN_RENDER_DIR="$out/tiles" TOWN_PROJECTION=1 TOWN_STUDY_SAMPLES=12 blender -b --python-exit-code 1 -P "$study/evening_study.py"
blender -b --python-exit-code 1 -P "$study/projection/pack.py" -- buildings "$out/tiles"
```

landscape.py는 evening_study.py에서 해안 광장에 맞게 지형, 물가, 숲 생성 부분을 교체한다. 원본 스크립트를 변경한 뒤에는 길과 해안선이 기존 마을에 맞는지 확인한다. 배포 시 town/index.html에서 live.js 버전도 갱신한다.
