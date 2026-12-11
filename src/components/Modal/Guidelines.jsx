import React, { useEffect, useRef, useState } from 'react';
import { Upload, Columns3, Palette, Download, Map, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useDraggableWindow } from './useDraggableWindow';
import { guideContent } from './guidelinesContent';
import './guidelines.css';

const icons = [Upload, Columns3, Palette, Download, Map];

export const Guidelines = ({ onClose }) => {
  const dialog = useRef(null);
  const scroll = useRef(null);
  const tabs = useRef([]);
  const dragHandle = useDraggableWindow(dialog);
  const [language, setLanguage] = useState('en');
  const [active, setActive] = useState(0);
  const copy = guideContent[language];
  const section = copy.sections[active];
  useEffect(() => { dialog.current?.show(); }, []);
  useEffect(() => { if (scroll.current) scroll.current.scrollTop = 0; }, [active, language]);
  const navigateTabs = (event, index) => {
    const last = copy.sections.length - 1;
    const next = { ArrowRight: (index + 1) % (last + 1), ArrowLeft: (index + last) % (last + 1), Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  };
  return createPortal(
    <dialog ref={dialog} className="guidelines-dialog" aria-labelledby="guidelines-title" onClose={onClose} onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); dialog.current.close(); } }}>
      <div className="guidelines-heading draggable-window-header" {...dragHandle}>
        <h2 id="guidelines-title" lang={language}>{copy.title}</h2>
        <div className="guidelines-language" role="group" aria-label="Language">
          <button type="button" aria-pressed={language === 'my'} onClick={() => setLanguage('my')}>မြန်မာ</button>
          <button type="button" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>English</button>
        </div>
        <button type="button" className="guidelines-dismiss" aria-label={copy.close} onClick={() => dialog.current.close()}><X size={20} /></button>
      </div>
      <nav className="guidelines-tabs" role="tablist" aria-label={copy.navigation}>
        {copy.sections.map((item, i) => {
          const Icon = icons[i];
          return <button key={i} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" id={`guide-tab-${i}`} aria-controls="guide-section" aria-selected={active === i} tabIndex={active === i ? 0 : -1} onClick={() => setActive(i)} onKeyDown={(event) => navigateTabs(event, i)}><Icon size={17} aria-hidden="true" /><span>{item.title}</span></button>;
        })}
      </nav>
      <div className="guidelines-scroll" ref={scroll} role="tabpanel" id="guide-section" aria-labelledby={`guide-tab-${active}`} tabIndex={0} lang={language}>
        <div className="guidelines-body">
          <h3 className="guidelines-section-title">{section.heading}</h3>
          <p className="guidelines-section-intro">{section.intro}</p>
          <div className="guidelines-topics">
            {section.topics.map(([title, description], i) => <section className="guidelines-topic" key={i}><h4>{title}</h4><p>{description}</p></section>)}
          </div>
          {copy.note && <p className="guidelines-note">{copy.note}</p>}
        </div>
      </div>
    </dialog>, document.body
  );
};
