import {it,expect,describe} from 'vitest'
import {makeItem} from '../../model'
import {localChecks,lookup,previewEndpoint,scope,toReference,type Citation} from '../rules'

const project={...makeItem('project','Local'),rev:10}
const short: Citation={id:'100',source:'MED',title:'A',doi:'10.1000/A',pmid:'100',authors:'![](a)',journal:'J',year:'2000',date:'',type:''}

describe('assistant · local checks and explicit requests',()=>{
  it('never selects entries from a different project or marks a task complete',()=>{
    const task={...makeItem('task','follow',project.id),follow:'2001-01-01',rev:3}
    const other={...task,projectId:'other'}
    const [clue]=localChecks([task,other],project)
    expect(clue.item).toBe(task)
    expect(task.status).toBe('todo')
    expect(localChecks([task,other])).toEqual([])
    const muted={...task,assistantMute:{rev:4,fact:clue.fact},rev:4}
    expect(localChecks([muted],project)).toEqual([])
    expect(localChecks([{...muted,rev:5}],project)).toHaveLength(1)
  })
  it('only includes project ID and revision in the local scope, never text',()=>{
    expect(scope({...project,body:'must not be sent'})).toEqual({project:project.id,revision:10})
    expect(scope()).toEqual({project:null,revision:null})
  })
  it('uses exact literature identifiers within scope and never marks a citation as verified',()=>{
    const ref=toReference(short,'public words',project)
    expect(ref.scope).toBe('unknown')
    expect(ref.publication).toBe('unknown')
    expect(ref.body).not.toContain('![](a)')
    expect(lookup(short,[ref],project)).toBe(ref)
    expect(lookup(short,[ref])).toBeUndefined()
    const sibling={...short,id:'101',pmid:'101',doi:'https://doi.org/10.1000/a'}
    expect(lookup(sibling,[ref],project)).toBe(ref)
    expect(lookup({...sibling,doi:''},[ref],project)).toBeUndefined()
  })
  it('accepts full HTTPS and loopback addresses, rejects query secrets, insecure remote HTTP and inline credentials',()=>{
    expect(previewEndpoint('https://example.org/')).toBe('https://example.org/')
    expect(previewEndpoint('https://example.org/chat')).toBe('https://example.org/chat')
    expect(previewEndpoint('http://127.0.0.1:7777/chat')).toBeTruthy()
    for(const url of ['https://example.org/chat?key=hi','http://example.org/chat','https://user@example.org/chat','file:///x'])expect(previewEndpoint(url)).toBe('')
  })
})
