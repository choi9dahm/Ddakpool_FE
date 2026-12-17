@AGENTS.md

# FE 설계 규칙

제품 워크플로우는 상위 저장소의 `../CLAUDE.md` 와
`../docs/workflow/RULES.md` 를 따른다. 이 파일은 FE Plan을 쓸 때의
설계 제약만 담는다.

## 스택 사실
- Next.js App Router + TypeScript. `src/app/(app)`, `src/app/(auth)` 두
  라우트 그룹.
- 서버 상태: `@tanstack/react-query`. 클라이언트 상태: `zustand`.
- 스타일: Tailwind CSS. 디자인 토큰은 `src/lib/design-tokens.ts`.
- 인증: `@supabase/ssr`. 세션 갱신은 `src/middleware.ts`.
- 스키마 검증: `zod` (`src/lib/validators.ts`).
- 분석: `posthog-js` (`src/lib/analytics.ts`).
- BE 호출은 전부 `src/lib/api-client.ts` 를 거친다.

## Plan을 쓸 때
- 새 컴포넌트를 만들기 전에 `src/components/ui/` 에 쓸 수 있는 것이
  있는지 먼저 확인하고, 있으면 재사용을 Plan에 명시한다.
- 색·간격·반경 값을 Plan에 직접 쓰지 않는다. `design-tokens.ts` 의
  토큰 이름으로 쓴다. 토큰이 없으면 토큰 추가를 단계로 넣는다.
- 서버 데이터는 react-query 키 단위로 설계한다. Plan에 쿼리 키와
  무효화 시점을 적는다.
- 전역 상태를 새로 만들기 전에 서버 상태나 URL 상태로 충분한지 따진다.
- 새 API 호출이 필요하면 `../docs/contracts/PRD-<NNN>.openapi.yaml`
  의 어느 operation 을 쓰는지 단계마다 적는다.
- 로딩·빈 상태·에러 상태를 각각 어떤 UI로 처리할지 Plan에 적는다.
  셋 중 하나라도 비면 Plan이 아직 안 끝난 것이다.
- 인증 필요 화면이면 비로그인·게스트(`src/lib/guest.ts`) 동작을 적는다.

## 검증 방법
자동 테스트 러너가 없다. Plan의 검증 단계는 다음 중에서 고른다.

- `npm run lint`
- `npm run build` (타입 오류 포함)
- `npm run dev` 후 수동 확인 — 확인할 화면과 조작을 구체적으로 적는다.
- Playwright 스크립트 (`scripts/` 참고)
