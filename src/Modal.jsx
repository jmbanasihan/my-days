import { useEffect, useRef } from 'react'
import { dialog } from './ui.js'

// A small pop-up. Its content is a function that receives "close".
export function Modal({ title, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => {
    if (ref.current.open) return
    ref.current.showModal()
    const field = ref.current.querySelector('input:checked, input:not([type=radio], [hidden])')
    field?.focus()
    if (field?.type === 'text') field.select()
  }, [])
  function close() {
    ref.current?.close() // puts the focus back where it was
    onClose() // the browser's own close event can come late
  }
  return (
    <dialog ref={ref} className={dialog} onClose={onClose} aria-labelledby="modal-title">
      <h2 id="modal-title" className="mb-4">{title}</h2>
      {children(close)}
    </dialog>
  )
}
