import { ConnectScreen } from './features/connect/ConnectScreen';
import { useConnect } from './features/connect/useConnect';
import { Shell } from './features/shell/Shell';

export function App() {
  const connect = useConnect();
  if (connect.status === 'checking') return null;
  if (connect.status === 'connected') return <Shell />;
  return <ConnectScreen connect={connect} />;
}
