import './page-guard';
import './index.css';
import { createSyncClient } from './realtime-client';
import type { ScreenId, ViewId } from './shared/views';

const screenAttr = (document.body.dataset.screen || 'Viewer') as ScreenId;
const viewsRoot = document.getElementById('views-root');

function applyViewToDom(activeView: ViewId): void {
  if (!viewsRoot) return;
  viewsRoot.dataset.activeView = activeView;

  const sections = viewsRoot.querySelectorAll<HTMLElement>('section[data-view]');
  sections.forEach((section) => {
    const isMatch = section.dataset.view === activeView;
    section.hidden = !isMatch;
    section.setAttribute('aria-hidden', String(!isMatch));
  });
}

createSyncClient({
  screen: screenAttr,
  onState: (state) => {
    applyViewToDom(state.view);
  },
});
