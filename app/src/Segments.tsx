import {ReactNode, useLayoutEffect, useRef} from "react"

// transitions.dev 16. Only measure on selection / layout changes, never on stream frames.
export function Segments({children,cls="",label}:{children:ReactNode,cls?:string,label:string}){
  const bar=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const root=bar.current!, pill=root.querySelector<HTMLElement>(".t-tabs-pill")!
    let previousWidth=-1
    const sync=()=>{
      const tab=root.querySelector<HTMLElement>(":scope > button.active")
      if(!tab){pill.hidden=true;return}
      const token=tab.textContent+"_"+tab.getAttribute("aria-label")
      const width=tab.offsetWidth+"px",height=tab.offsetHeight+"px"
      const location="translate("+tab.offsetLeft+"px,"+tab.offsetTop+"px)"
      const resized=previousWidth!==root.clientWidth
      previousWidth=root.clientWidth
      const changed=pill.dataset.tab!==token&&!resized
      if(changed && pill.style.width && !pill.hidden)pill.dataset.slide="true"
      else if(resized||(!changed && pill.style.width!==width))delete pill.dataset.slide
      pill.dataset.tab=token
      pill.hidden=false
      pill.style.width=width
      pill.style.height=height
      pill.style.transform=location
    }
    const observer=new ResizeObserver(sync)
    observer.observe(root)
    for(const child of root.querySelectorAll(":scope > button"))observer.observe(child)
    sync()
    const selection=new MutationObserver(sync)
    selection.observe(root,{subtree:true,attributes:true,attributeFilter:["class"],childList:true})
    return ()=>{selection.disconnect();observer.disconnect()}
  },[])
  return <div ref={bar} role="group" aria-label={label} className={"switch t-tabs "+cls}><i className="t-tabs-pill" aria-hidden="true"/>{children}</div>
}
