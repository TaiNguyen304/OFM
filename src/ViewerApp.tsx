import { useEffect, useState } from 'react';
import ViewerStage from './components/ViewerStage';
import { createSyncClient, getUrlRoomParams } from './realtime-client';
import type { SyncState } from './realtime-client';
import {
  DEFAULT_VIEW,
  createEmptyKhoiDongState,
  createEmptyMonitorData,
  createEmptyRoundControl,
  createEmptyShowData,
  createEmptyTangTocState,
  createEmptyVcnvState,
  createEmptyVeDichState,
  createEmptyChpState,
} from './shared/views';

export default function ViewerApp() {
  const [initialRoomId] = useState<string | null>(() => getUrlRoomParams().roomId);
  const [syncState, setSyncState] = useState<SyncState>({
    roomId: initialRoomId,
    roomError: null,
    view: DEFAULT_VIEW,
    showData: createEmptyShowData(),
    monitorData: createEmptyMonitorData(),
    roundControl: createEmptyRoundControl(),
    khoiDongState: createEmptyKhoiDongState(),
    khoiDongSyncedAtPerf: performance.now(),
    vcnvState: createEmptyVcnvState(),
    vcnvSyncedAtPerf: performance.now(),
    tangTocState: createEmptyTangTocState(),
    tangTocSyncedAtPerf: performance.now(),
    veDichState: createEmptyVeDichState(),
    veDichSyncedAtPerf: performance.now(),
    chpState: createEmptyChpState(),
    chpSyncedAtPerf: performance.now(),
    updatedAt: 0,
    connectedScreens: {},
    connected: false,
  });

  useEffect(() => {
    const client = createSyncClient({
      screen: 'Viewer',
      roomId: initialRoomId,
      onState: (next) => {
        setSyncState({ ...next });
      },
    });
    return () => client.destroy();
  }, [initialRoomId]);

  if (syncState.roomError === 'not-found') {
    return (
      <main className="flex min-h-screen w-full items-center justify-center bg-[#0B1120] p-6 text-slate-100">
        <div className="w-full max-w-md rounded-xl border border-red-800/70 bg-[#111827] p-6 text-center shadow-2xl">
          <h1 className="font-display text-xl text-white">Không tìm thấy phòng</h1>
          <p className="mt-2 text-sm text-slate-300">
            Mã phòng {initialRoomId || 'không hợp lệ'} không tồn tại hoặc đã kết thúc.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen w-full flex-col bg-[#0B1120]">
      <ViewerStage
        view={syncState.view}
        showData={syncState.showData}
        khoiDongState={syncState.khoiDongState}
        khoiDongSyncedAtPerf={syncState.khoiDongSyncedAtPerf}
        vcnvState={syncState.vcnvState}
        vcnvSyncedAtPerf={syncState.vcnvSyncedAtPerf}
        tangTocState={syncState.tangTocState}
        tangTocSyncedAtPerf={syncState.tangTocSyncedAtPerf}
        veDichState={syncState.veDichState}
        veDichSyncedAtPerf={syncState.veDichSyncedAtPerf}
        chpState={syncState.chpState}
        chpSyncedAtPerf={syncState.chpSyncedAtPerf}
        monitorData={syncState.monitorData}
        isPrimaryViewer
      />
    </main>
  );
}
