import { Row } from './Row';
import { ThemeSegment } from './ThemeSegment';

export function AppearanceSection() {
  return (
    <div className="set-group">
      <h2>Appearance</h2>
      <Row title="Theme">
        <ThemeSegment />
      </Row>
    </div>
  );
}
