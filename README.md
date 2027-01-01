# mentoring-on — 멘토링연구소 2027 온라인 요일반 소개·신청 사이트

- 주소: https://mentoring-on.vercel.app (Vercel, main 브랜치 자동 배포)
- 정적 사이트(빌드 없음): index.html · style.css · app.js · data.js · terms.html · privacy.html · consent.html
- 기수·날짜·인원·가격·사업자 정보·결제 설정은 Supabase 엣지함수 `mu-online`의 `catalog`에서 읽는다(표 mu_online_cohorts, mu_site_config 'online_biz'·'online_pay').
- 신청·증명서 업로드·추천 코드·토스 결제 승인·조회·후기 동의도 모두 `mu-online`이 처리한다. 관리는 멘토링대학교 웹앱 관리자 화면.
- 과정 소개 글(회차 주제·과제)은 data.js.

## 변경 요약 (2027-01-01 · ·509) — 🎁 첫 강의 무료
- 과정권(연간권) 신청 = **결제 없이 '첫 강의 무료 수강 신청'** → 첫 수업 무료 → 계속 들으면 **2회차 수업 전날까지 남은 회차만 결제**(8회→7회분 · 12회→11회분) → 결제 확인 = 바로 합류(웹앱 계정). 기한까지 결제 안 하면 자동 수강 종료, 비용 없음. **Zoom 면접 없앰.**
- 1회권은 그대로(신청 후 7일 안 입금) — 단 첫 수업 날짜는 고를 수 없음(무료 신청으로 안내).
- 첫 화면 칩 '🎁 첫 강의 무료로 들어 보기' · 수업료 안내 · 환불 규정(결제한 회차 기준, 예시 77만 원) · 신청 절차 · 약관 제3~5조 · 신청 모달 '2. 수강 방식'(과정권이면 결제 수단 숨김) · 완료 화면 · 조회 화면(결제 기한·계좌·💳 카드결제 버튼[`pay_start`] · 수업 Zoom 링크).
- 바로 열기 주소: `?course=<self|vision|mentor|stock|realty>&src=<출처>#apply` → 그 과정(가장 가까운 열린 기수)을 고른 채 신청 모달 · `?lookup=<조회코드>` → 조회 시트.
- 서버(`mu-online`) ·509 배포와 DB 마이그레이션(trial·trial_date) 뒤에 이 사이트를 배포해야 한다.
