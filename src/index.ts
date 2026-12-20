import { initI18n } from './i18n/i18n.ts';
import * as xb from 'xrblocks';

initI18n();
import { HadronLabScene } from './scene/HadronLabScene.ts';
import { ObservatoryHUD } from './ui/ObservatoryHUD.ts';
import { SimulationModuleId, SimulationOutput } from './types.ts';

document.addEventListener('DOMContentLoaded', () => {
  let hud: ObservatoryHUD | null = null;

  const labScene = new HadronLabScene(
    (moduleId: SimulationModuleId, output: SimulationOutput) => {
      hud?.syncFromScene(moduleId, output);
    }
  );

  hud = new ObservatoryHUD(labScene);

  const options = new xb.Options();
  options.setAppTitle('Hadron Astrophysics Simulation Lab');
  options.setAppDescription(
    'Scientific computational astrophysics, general relativity, and cosmology simulation environment.'
  );
  options.enableVR();
  options.enableSimulator = false;
  options.controllers.enabled = false;
  options.controllers.enabledMouse = false;
  options.controllers.visualization = false;
  options.controllers.visualizeRays = false;
  options.hands.enabled = false;
  options.hands.visualization = false;
  options.hands.visualizeJoints = false;
  options.hands.visualizeMeshes = false;
  options.reticles.enabled = false;
  options.xrButton.enabled = false;
  options.xrButton.showEnterSimulatorButton = false;
  options.xrButton.alwaysAutostartSimulator = false;
  options.simulator.environments = [];
  options.simulator.simulatorSettingsPanel.enabled = false;
  options.simulator.handPosePanel.enabled = false;
  options.simulator.instructions.enabled = false;
  options.simulator.instructions.overlayEnabled = false;

  xb.add(labScene);
  xb.init(options);
});
