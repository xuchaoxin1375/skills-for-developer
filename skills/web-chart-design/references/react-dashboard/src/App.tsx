import { useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { ScenarioTabs, type Scenario } from './components/ScenarioTabs';
import { SensorScene } from './scenes/sensor/SensorScene';
import { RequestLogScene } from './scenes/request-log/RequestLogScene';

function readScenario(): Scenario {
  if (typeof window === 'undefined') return 'sensor';
  return window.location.hash === '#request-log' ? 'request-log' : 'sensor';
}

export default function App() {
  const [scenario, setScenario] = useState<Scenario>(readScenario);

  useEffect(() => {
    const onHashChange = () => setScenario(readScenario());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const changeScenario = (next: Scenario) => {
    setScenario(next);
    if (window.location.hash !== `#${next}`) {
      window.history.replaceState(null, '', `#${next}`);
    }
  };

  const tabs = (
    <ScenarioTabs value={scenario} onChange={changeScenario} />
  );

  return (
    <AppShell>
      {scenario === 'sensor' ? (
        <div
          role="tabpanel"
          id="panel-sensor"
          aria-labelledby="tab-sensor"
          className="min-w-0"
        >
          <SensorScene tabs={tabs} />
        </div>
      ) : (
        <div
          role="tabpanel"
          id="panel-request-log"
          aria-labelledby="tab-request-log"
          className="min-w-0"
        >
          <RequestLogScene tabs={tabs} />
        </div>
      )}
    </AppShell>
  );
}
