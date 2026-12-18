import {useLayoutEffect, useRef, type ReactNode} from 'react';
import {X} from 'lucide-react';

export function Dialog({title,close,error,children,busy=false}:{
  title:string;close:()=>void;error:string;children:ReactNode;busy?:boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const alert = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    node.querySelector<HTMLElement>('[data-focus], input:not([type="hidden"]),select')?.focus();
    return () => node.close();
  }, []);
  useLayoutEffect(() => {
    if (error) alert.current?.scrollIntoView({block:'nearest'});
  }, [error]);
  return <dialog ref={dialog} className="modal" aria-label={title}
    onCancel={e=>{e.preventDefault();if (!busy) close()}}
    onClick={e=>{if (!busy && e.target===e.currentTarget) {
      const rect=e.currentTarget.getBoundingClientRect();
      if(e.clientX<rect.left || e.clientX>rect.right || e.clientY<rect.top || e.clientY>rect.bottom) close();
    }}}>
    <div className="panel-heading">
      <h2>{title}</h2><button className="icon" disabled={busy} onClick={close} aria-label="ปิดหน้าต่าง"><X size={20}/></button>
    </div>
    {error && <div ref={alert} className="error" role="alert">{error}</div>}
    {children}
  </dialog>;
}
