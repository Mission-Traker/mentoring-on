# mentoring-on — 멘토링연구소 2027 온라인 요일반 소개·신청 사이트

- 주소: https://mentoring-on.vercel.app (Vercel, main 브랜치 자동 배포)
- 정적 사이트(빌드 없음): index.html · style.css · app.js · data.js · terms.html · privacy.html · consent.html
- 기수·날짜·인원·가격·사업자 정보·결제 설정은 Supabase 엣지함수 `mu-online`의 `catalog`에서 읽는다(표 mu_online_cohorts, mu_site_config 'online_biz'·'online_pay').
- 신청·증명서 업로드·추천 코드·토스 결제 승인·조회·후기 동의도 모두 `mu-online`이 처리한다. 관리는 멘토링대학교 웹앱 관리자 화면.
- 과정 소개 글(회차 주제·과제)은 data.js.
