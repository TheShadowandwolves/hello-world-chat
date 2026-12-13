import { useEffect, useRef, useState } from 'react';
import type { Media } from '../lib/types';
import { Icon } from './ui';

export function MediaGallery({ media, layout = 'grid' }: { media: Media[]; layout?: 'grid' | 'carousel' }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  // Both views derive their content from current permitted media, including after revocation.
  const selected = media.find(item => item.id === selectedId) || null;
  const activeIndex = Math.max(0, media.findIndex(item => item.id === activeId));
  const visibleMedia = layout === 'carousel' ? media.slice(activeIndex, activeIndex + 1) : media;

  useEffect(() => {
    if (selected) dialog.current?.showModal();
    else dialog.current?.close();
  }, [selected]);

  return <>
    <div className={`media-gallery ${layout === 'carousel' ? 'media-carousel' : `media-count-${Math.min(media.length, 4)}`}`}>
      {visibleMedia.map((item, index) => {
        const number = (layout === 'carousel' ? activeIndex : index) + 1;
        return <div className="media-tile" key={item.id}>
          {item.mime.startsWith('video/')
            ? <video src={item.url} controls preload="metadata" aria-label={`Shared video ${number}`} />
            : <button className="media-open" onClick={() => setSelectedId(item.id)} aria-label={`Open photo ${number}`}><img src={item.url} alt={`Shared photo ${number}`} loading="lazy" /></button>}
        </div>;
      })}
      {layout === 'carousel' && media.length > 1 && <>
        <span className="media-position" aria-live="polite">{activeIndex + 1} / {media.length}</span>
        {activeIndex > 0 && <button className="media-carousel-arrow media-previous" onClick={() => setActiveId(media[activeIndex - 1].id)} aria-label="Previous attachment"><Icon name="back" size={18} /></button>}
        {activeIndex < media.length - 1 && <button className="media-carousel-arrow media-next" onClick={() => setActiveId(media[activeIndex + 1].id)} aria-label="Next attachment"><Icon name="chevron" size={18} /></button>}
      </>}
    </div>
    <dialog ref={dialog} className="lightbox" onCancel={() => setSelectedId(null)} aria-label="Photo viewer">
      <button className="icon-button lightbox-close" onClick={() => setSelectedId(null)} aria-label="Close photo viewer"><Icon name="close" /></button>
      {selected && <img src={selected.url} alt="Shared photo, enlarged" />}
    </dialog>
  </>;
}
