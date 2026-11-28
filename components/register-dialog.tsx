'use client'
import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import Register from './register'

export default function RegisterDialog({ storageKey }: { storageKey: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const router = useRouter()
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  function close() { router.push('/') }
  return <dialog ref={dialog} className="register-dialog" aria-labelledby="register-heading" onCancel={event => { event.preventDefault(); close() }}>
    <div className="dialog-heading"><h1 id="register-heading">설문 등록</h1><button className="quiet" type="button" aria-label="등록 닫기" onClick={close}><X size={20}/></button></div>
    <Register storageKey={storageKey} onClose={close}/>
  </dialog>
}
