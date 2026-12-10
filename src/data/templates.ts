import type { Palace, Station } from '../types';

export type TemplateId = 'home-10' | 'commute-subway' | 'office-10';

export interface PalaceTemplate {
  id: TemplateId;
  name: string;
  short: string;
  reason: string;
  stations: Station[];
}

const mk = (names: [string, string][]): Station[] =>
  names.map(([name, note], i) => ({ id: `s${i + 1}`, order: i + 1, name, note }));

/** 지점 템플릿 3종 — 각 10지점, 템플릿 안에서 지점 이름은 서로 다르다. */
export const TEMPLATES: PalaceTemplate[] = [
  {
    id: 'home-10',
    name: '우리 집 10지점',
    short: '우리 집',
    reason: '하루에 여러 번 지나가는 경로라 지점이 저절로 떠오른다.',
    stations: mk([
      ['현관', '문을 열고 발을 들이는 곳'],
      ['신발장', '문 옆, 문을 닫으면 바로 앞'],
      ['거실 소파', '신발장에서 세 걸음'],
      ['TV장', '소파 정면'],
      ['주방 싱크대', 'TV장 옆을 돌아'],
      ['냉장고', '싱크대 오른쪽'],
      ['책상', '냉장고를 지나 방 안'],
      ['침대', '책상 뒤 창문 아래'],
      ['욕실 거울', '침대에서 나와 왼쪽'],
      ['베란다 빨래건조대', '마지막, 바람이 드는 곳'],
    ]),
  },
  {
    id: 'commute-subway',
    name: '출근길 지하철 10지점',
    short: '출근길',
    reason: '매일 같은 순서로 지나가서 순서 기억이 저절로 붙는다.',
    stations: mk([
      ['집 앞 버스정류장', '출발점'],
      ['지하철 개찰구', '카드 대는 곳'],
      ['승강장 스크린도어', '기다리는 자리'],
      ['전동차 안 손잡이', '잡고 서는 곳'],
      ['환승 통로', '걸어서 넘어가는 곳'],
      ['환승 승강장', '두 번째 줄'],
      ['출구 계단', '올라가는 곳'],
      ['출구 앞 편의점', '커피 사는 곳'],
      ['사무실 엘리베이터', '층 버튼'],
      ['내 책상', '도착점'],
    ]),
  },
  {
    id: 'office-10',
    name: '사무실 10지점',
    short: '사무실',
    reason: '일하는 동안 계속 눈에 들어오는 공간이라 시간을 붙여 두기 좋다.',
    stations: mk([
      ['사무실 출입문', '들어서는 곳'],
      ['프런트 데스크', '방문자 명부'],
      ['회의실 문', '유리문'],
      ['회의실 테이블', '가운데 큰 탁자'],
      ['탕비실 정수기', '물 뜨는 곳'],
      ['탕비실 커피머신', '정수기 옆'],
      ['복사기', '복도 끝'],
      ['팀장 자리', '창가 옆'],
      ['내 책상', '모니터 두 대'],
      ['창가 화분', '마지막 지점'],
    ]),
  },
];

export function templateToPalace(t: PalaceTemplate, count?: number): Palace {
  const stations = (count ? t.stations.slice(0, Math.max(count, 1)) : t.stations).map((s) => ({ ...s }));
  return { templateId: t.id, name: t.name, reason: t.reason, stations };
}

export const STATION_NAME_MAX = 20;

/** 지점 이름 검증: 빈 이름 금지, 20자 제한, 중복 금지 */
export function validateStations(stations: Station[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  stations.forEach((s, i) => {
    const name = s.name.trim();
    if (!name) errors.push(`${i + 1}번 지점 이름이 비어 있습니다.`);
    else if (name.length > STATION_NAME_MAX) errors.push(`${i + 1}번 지점 이름은 ${STATION_NAME_MAX}자 이하여야 합니다.`);
    if (name && seen.has(name)) errors.push(`${i + 1}번 지점 이름 "${name}"이 다른 지점과 겹칩니다.`);
    seen.add(name);
  });
  return errors;
}
