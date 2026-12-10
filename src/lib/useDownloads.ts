import { useEffect, useState } from 'react';
import { downloadsAvailable } from './download';

/**
 * 이 화면에서 파일 내려받기를 쓸 수 있는지. false면 내려받기 버튼을 감추고 안내를 보인다.
 * Claude 사이트에서는 처음에 null(아직 모름)이고, 내려받기 기능이 답하면 true/false가 된다.
 */
export function useDownloadsAvailable(): boolean | null {
  const [ok, setOk] = useState<boolean | null>(__HOST__ === 'artifact' ? null : true);
  useEffect(() => {
    let live = true;
    void downloadsAvailable().then((v) => {
      if (live) setOk(v);
    });
    return () => {
      live = false;
    };
  }, []);
  return ok;
}
