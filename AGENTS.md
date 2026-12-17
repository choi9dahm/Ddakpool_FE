<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# FE 구현·검증 규칙

제품 워크플로우와 구현 게이트는 상위 저장소의 `../AGENTS.md` 와
`../docs/workflow/RULES.md` 를 따른다. 이 파일은 FE 코드 규칙만 담는다.

## 구현 범위
- `../docs/plans/PRD-<NNN>/fe.plan.md` 의 단계만 구현한다.
- Plan에 없는 리팩터링·구조 변경·의존성 추가는 사용자에게 확인한다.
- 이 저장소는 독립된 Git 저장소다. 여기서 커밋한다.

## 코드 규칙
- BE 호출은 `src/lib/api-client.ts` 를 통해서만 한다. 컴포넌트에서
  `fetch` 를 직접 쓰지 않는다.
- API 응답은 `zod` 스키마로 파싱한 뒤 쓴다. 타입 단언으로 대체하지
  않는다.
- 색·간격·폰트는 `src/lib/design-tokens.ts` 의 토큰과 Tailwind 클래스만
  쓴다. 임의 hex 값과 매직 넘버를 넣지 않는다.
- 기존 `src/components/ui/` 컴포넌트를 먼저 찾아 쓴다. 비슷한 것을
  새로 만들지 않는다.
- 서버 데이터는 react-query 로 다룬다. `useEffect` + `useState` 로
  패칭을 다시 구현하지 않는다.
- 클라이언트 컴포넌트는 필요한 곳에만 `'use client'` 를 붙인다.
- 비밀값을 클라이언트 번들에 넣지 않는다. `NEXT_PUBLIC_` 접두사가
  붙은 값은 전부 공개된다고 보고 다룬다.
- 사용자에게 보이는 문구는 한국어로 쓴다.

## 검증
구현 후 최소 다음을 실행한다.

```
npm run lint
npm run build
```

둘 다 통과해야 완료로 보고한다. 실행하지 않았으면 통과했다고 쓰지
않는다. UI 변경은 `npm run dev` 로 실제 화면을 확인하고, 확인한 화면과
조작을 보고에 적는다.
