import { createContext, useContext, useEffect, useState, useRef, type ReactNode } from 'react';
import { apiClient, unwrapResponse, type ApiResponse } from '../../services/api/client';

type Directory = Record<string, string>;
const Avatars = createContext<Directory>({});

export const AvatarSaved = createContext<(url: string) => void>(() => undefined);

export function AvatarProvider({ userId, children }: { userId: number | string; children: ReactNode }) {
  const [images, setImages] = useState<Directory>({});
  const recentUpload = useRef<string>();
  useEffect(() => {
    let request: AbortController | undefined;
    const refresh = async () => {
      request?.abort();
      const current = new AbortController();
      request = current;
      recentUpload.current = undefined;
      try {
        const response = await apiClient.get<ApiResponse<Directory>>('/employee-profiles/avatars', { signal: current.signal });
        if (current.signal.aborted) return;
        const directory = unwrapResponse(response.data);
        // An upload may have completed after this request started.
        setImages(recentUpload.current ? { ...directory, [userId]: recentUpload.current } : directory);
      } catch {
        // Keep the last successful directory during transient connection errors.
      }
    };
    void refresh();
    window.addEventListener('app:reload', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      request?.abort();
      window.removeEventListener('app:reload', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [userId]);
  const saved = (url: string) => {
    recentUpload.current = url;
    setImages(previous => ({ ...previous, [userId]: url }));
  };
  return <Avatars.Provider value={images}><AvatarSaved.Provider value={saved}>{children}</AvatarSaved.Provider></Avatars.Provider>;
}

type Props = {
  id?: number | string | null;
  name?: string;
  src?: string;
  className?: string;
};

export function UserAvatar({ id, name, src, className = '' }: Props) {
  const images = useContext(Avatars);
  const url = (id != null && images[String(id)]) || src;
  const [failed, setFailed] = useState<string>();
  return (
    <span aria-hidden="true" className={'grid shrink-0 place-items-center overflow-hidden rounded-full font-bold ' + className}>
      {url && url !== failed
        ? <img src={url} alt="" className="h-full w-full object-cover" onError={() => setFailed(url)} />
        : name?.trim().charAt(0).toLocaleUpperCase('vi') || '?'}
    </span>
  );
}
