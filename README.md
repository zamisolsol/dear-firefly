# 반디야, 있잖아 · Dear Firefly

> 「오늘 하루, 누구에게도 하지 못한 이야기가 있나요?」

토끼와 등불배를 타고 아침, 노을, 밤의 강을 여행해 보세요. 마음에 걸리는 이야기를 적으면 불꽃이 피어오르고, 별 조각이 물 위에 떠오를 때 위로의 한마디가 도착합니다.

## 즐기는 방법

- 물 위를 누르면 배가 움직이고, 하늘을 드래그하면 시점이 돌아갑니다.
- **고민 날리기** 버튼이나 키보드 **B**로 글을 적고 금빛 버들, 분홍 모란, 푸른 별비 중 하나를 골라 보세요.
- 폭죽을 보고 **계속 떠가기**를 누르면 원래 자리에서 여행을 이어갑니다.

게임은 입력한 고민을 서버에 전송하거나 저장하지 않습니다. 여행 기록과 설정은 현재 브라우저에 저장됩니다.

## GitHub Pages에 올리기

1. 압축을 푼 뒤 안에 있는 파일을 모두 GitHub 저장소의 최상위에 올리고 커밋하세요. 저장소를 열자마자 `index.html`이 보여야 합니다.
2. 저장소 **Settings → Pages**로 이동한 뒤 **Build and deployment**에서 **Deploy from a branch**를 선택하세요.
3. 파일을 올린 브랜치(예를 들어 `main`)와 **/(root)** 를 선택하고 **Save**를 누르세요.
4. 게시가 끝나면 같은 화면에서 게임 주소를 열어 보세요.

[GitHub Pages 공식 게시 안내](https://docs.github.com/ko/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## 내 컴퓨터에서 미리 보기

3D 모델과 하늘 파일을 불러오려면 HTTP 서버가 필요합니다. Python 3가 설치된 Windows에서는 압축을 푼 폴더에서 터미널을 열고 아래 명령을 실행하세요.

```powershell
py -m http.server 8000 --bind 127.0.0.1
```

브라우저에서 [게임 열기](http://127.0.0.1:8000/)를 선택하세요. 서버를 종료하려면 터미널에서 Ctrl+C를 누르세요.

## 글꼴

함께 제공한 글꼴의 사용 조건은 [Font-LICENSE.txt](Font-LICENSE.txt)에 있습니다.
