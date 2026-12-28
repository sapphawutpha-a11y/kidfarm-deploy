/* Public barrel for src/ui. */
export { UIManager, APP_VERSION } from './uiManager';
export { TitleScreen } from './title';
export { PanelRenderer, type PanelActions } from './panels';
export { ActivityPanels, type ActivityPanelActions } from './activityPanels';
export { SaveManagerModal, type SaveManagerHost, type SaveOverview } from './saveManagerModal';
export { applyUiSkin } from './skin';
export { $, esc } from './dom';
export type { DialogState, ModalOptions, NotifEntry, PortraitInfo, UIHostCallbacks } from './dom';
