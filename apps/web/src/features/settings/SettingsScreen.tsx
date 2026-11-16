import { AiSection } from './AiSection';
import { AppearanceSection } from './AppearanceSection';
import { ConnectionSection } from './ConnectionSection';
import { DataSection } from './DataSection';
import { DevicesSection } from './DevicesSection';
import { ThisComputerSection } from './ThisComputerSection';
import { ToolsSection } from './ToolsSection';
import '../../styles.narrow.settings.css';

export function SettingsScreen() {
  return (
    <div className="settings">
      <div className="page-head">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-meta">Cache 0.1.0 · open source</p>
        </div>
      </div>
      <ConnectionSection />
      <ThisComputerSection />
      <DevicesSection />
      <AiSection />
      <ToolsSection />
      <AppearanceSection />
      <DataSection />
    </div>
  );
}
