import type { Attachment } from '@/lib/attachment-types'

export default function Attachments({ items, onRemove }: { items?: Attachment[]; onRemove?: (id: string) => void }) {
  if (!items?.length) return null
  return <ul className="attachments">
    {items.map(item => {
      const url = '/api/attachments/' + item.id
      return <li key={item.id}>
        {item.kind === 'image' && <img src={url} alt={item.name} loading="lazy"/>}
        {item.kind === 'video' && <video controls playsInline preload="metadata" aria-label={item.name} src={url}/>}
        <div className="attachment-caption">
          <a href={url} download={item.name}>{item.name} 다운로드</a>
          {onRemove && <button className="quiet" type="button" onClick={() => onRemove(item.id)}>삭제</button>}
        </div>
      </li>
    })}
  </ul>
}
