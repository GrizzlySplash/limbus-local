# 자료 및 구현 출처

Limbus Local은 개인 로컬 사용을 위한 비공식 도구이며 Project Moon과 제휴하거나 보증받은 프로젝트가 아닙니다. 게임 이름, 캐릭터, 설명과 이미지에 관한 권리는 각각의 권리자에게 있습니다.

## 도감 데이터

- [Archivum 한국어 덱 빌더](https://www.archivum.dev/ko/limbus/builder): 인격·E.G.O 스킬, 수치, 패시브 및 이미지 경로
- [Archivum E.G.O 기프트 도감](https://www.archivum.dev/ko/limbus/egoGifts): 기프트 효과, 강화 단계, 조합 정보 및 이미지 경로
- [Archivum 테마팩 도감](https://www.archivum.dev/ko/limbus/themePacks): 거울 던전 테마팩 ID와 세로형 전용 이미지 경로
- [Limbus Company Wiki E.G.O 기프트 목록](https://limbuscompany.wiki.gg/wiki/List_of_E.G.O_Gifts): 현재 거울 던전 기프트의 통상·테마팩·EXTREME 분류 검증
- [나무위키 거울 던전 7](https://namu.wiki/w/Limbus%20Company/%EA%B1%B0%EC%9A%B8%20%EB%8D%98%EC%A0%84/%EA%B1%B0%EC%9A%B8%20%EB%8D%98%EC%A0%84%207): 테마팩별 난이도, 출현 층, 보스 및 전용 기프트 관계
- [LimbusDeck 인격 데이터베이스](https://limbusdeck.com/ko/database/identities): 인격 메타데이터와 카드 썸네일
- [LimbusDeck E.G.O 데이터베이스](https://limbusdeck.com/ko/database/egos): E.G.O 메타데이터와 썸네일

`tools/update-data.mjs`는 위 페이지에 공개된 구조화된 데이터를 사용자가 직접 실행한 시점에 내려받아 `data/catalog.json`으로 정리합니다. 원본 사이트의 구조가 바뀌면 갱신 도구도 수정해야 할 수 있습니다.

## 덱 코드

게임 덱 코드의 비트 구조는 [R894/LimbusTeamCodes](https://github.com/R894/LimbusTeamCodes)를 참고해 브라우저 표준 API로 다시 구현했습니다. 해당 참고 프로젝트는 MIT License로 공개되어 있으며 원문은 링크한 저장소에서 확인할 수 있습니다.

## 로컬 이미지

이미지는 화면에 필요한 카드·아이콘 크기만 원본 CDN에서 받아 `assets/catalog`에 보관합니다. 공개 재배포나 상업적 이용 가능 여부를 뜻하지 않습니다. 이 프로젝트 폴더를 다른 사람에게 배포하기 전에는 원본 서비스와 권리자의 조건을 별도로 확인하세요.
