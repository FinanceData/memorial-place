import { Link } from 'react-router-dom';
import { Empty } from '../components/ui';

export default function NotFound() {
  return <Empty title="없는 방이에요" body="주소가 바뀌었거나 지워진 페이지입니다. 홈에서 데모로 바로 시작할 수 있어요." action={<Link to="/" className="btn btn-primary no-underline">홈으로</Link>} />;
}
