# 식당 예약 자동화 도구 실행 방법

이 앱은 가짜 후보 데이터를 쓰지 않습니다. 식당 후보 목록은 네이버 공식 지역검색 API에서 받은 결과만 보여줍니다.

## 1. 네이버 API 키 준비

네이버 개발자 센터에서 애플리케이션을 등록하고 Search API 사용 권한을 받은 뒤 아래 두 값을 준비합니다.

- `NAVER_CLIENT_ID`
- `NAVER_CLIENT_SECRET`

## 2. 실행

PowerShell에서 이 폴더로 이동한 뒤 실행합니다.

```powershell
$env:NAVER_CLIENT_ID="발급받은 Client ID"
$env:NAVER_CLIENT_SECRET="발급받은 Client Secret"
node server.js
```

그 다음 브라우저에서 아래 주소를 엽니다.

```text
http://127.0.0.1:4175
```

## 주의

- `index.html` 파일을 직접 열면 실제 네이버 API를 호출할 수 없습니다.
- 주차 가능 여부, 룸 보유 여부, 예약 가능 시간은 네이버 지도 상세 화면에서 최종 확인해야 합니다.
- 이 도구는 예약을 자동 확정하지 않고, 팀장이 직접 최종 확인하도록 돕는 보조 도구입니다.
