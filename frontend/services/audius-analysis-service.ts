import { getBackendSession } from './backend-session';

export interface AudiusAnalysisStatus {
  state: 'queued' | 'analyzing' | 'ready' | 'failed' | 'idle' | 'disabled' | 'busy';
  message?: string | null;
  features?: {energy: number; instrumentalness: number; valence?: number; bpm?: number; is_estimated?: boolean};
}

/** Poll only the selected imported track. Cancel on track changes or provider disposal. */
export function watchAudiusAnalysis(sourceId: string, onStatus: (status: AudiusAnalysisStatus) => void) {
  let active=true, attempts=0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;
  const poll=async()=>{
    const session=getBackendSession();
    if(!session || !active)return;
    const account=session.userId;
    controller=new AbortController();
    const timeout=setTimeout(()=>controller?.abort(),10000);
    try {
      const response=await fetch(`${process.env.EXPO_PUBLIC_BACKEND_URL || 'http://localhost:5000'}/api/audius/tracks/${encodeURIComponent(sourceId)}/analysis`,{
        headers:{Authorization:`Bearer ${session.token}`},signal:controller.signal,
      });
      const result=await response.json();
      if(!response.ok || !result.success)throw Error('Không tải được trạng thái phân tích.');
      if(!active || getBackendSession()?.userId!==account)return;
      const status=result.data as AudiusAnalysisStatus;
      if(!status || !['queued','analyzing','ready','failed','idle','disabled','busy'].includes(status.state))throw Error('Trạng thái phân tích không hợp lệ.');
      onStatus(status);
      if(['queued','analyzing'].includes(status.state)) {
        if(++attempts<60)timer=setTimeout(()=>void poll(),3000);
        else onStatus({state:'failed',message:'Phân tích đang mất nhiều thời gian. Phát lại bài để kiểm tra sau.'});
      }
    } catch {
      if(active && getBackendSession()?.userId===account)onStatus({state:'failed',message:'Chưa cập nhật được đặc tính âm thanh. Nhạc vẫn phát bình thường.'});
    } finally {clearTimeout(timeout);}
  };
  void poll();
  return ()=>{active=false;clearTimeout(timer);controller?.abort();};
}
