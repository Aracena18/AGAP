import { OptionSummary } from './MemberOptionSummary';
export { OptionSummary } from './MemberOptionSummary';
import { ResponseCard,ResponseSource } from '../../shared/ui/ResponseCard';
import { useCallback,useRef,useState,type FormEvent } from 'react';
import type { z } from 'zod';
import { schemas } from '../../../../../packages/contracts/src/schemas';
import { useMember } from './MemberContext';
import { useResource } from './useResource';
import { useCommand } from '../../shared/hooks/useCommand';
import { useUnsavedChanges } from '../../shared/hooks/useUnsavedChanges';
import { parsePesoInput } from '../../domain/evidence';
import { Badge,Button,Money,Notice } from '../../shared/ui';
import { CommandError,ReadState } from './MemberFeedback';
import styles from './MemberApp.module.css';
type Output<K extends keyof typeof schemas>=z.output<(typeof schemas)[K]>;
export function EvidencePanel({record,changed}:{record:Output<'MemberApplication'>;changed:()=>void}){
  const {client}=useMember(),load=useCallback((signal:AbortSignal)=>client.getMemberEvidence(record.id,{signal}),[client,record.id]),read=useResource(load);
  return <section className={`panel panel-body ${styles.section}`} aria-label="Supporting information"><h2>Supporting information</h2><p>Only add records relevant to your income, expenses or this request. A document and an independently checked claim have different statuses.</p><ReadState {...read}/>{read.data?.state==='unavailable'?<Notice tone="warning">{read.data.message}</Notice>:read.data?.state==='available'&&<>
    <UploadForm applicationId={record.id} saved={()=>{read.refreshKeepingData();changed();}}/>
    {read.data.data.sources.length===0?<p>No documents are recorded for this application.</p>:<div className={styles.section}>{read.data.data.sources.map(source=><article key={source.id} id={`source-${source.id}`} tabIndex={-1}><h3>{source.fileName}</h3><div className="actions"><Badge>{source.state==='quarantined'?'Received · awaiting file checks':source.state==='cleared'?'File cleared for review':'File blocked'}</Badge><Badge>{source.verification==='not_checked'?'Claim not independently checked':`Independent check: ${source.verification}`}</Badge></div>{source.state==='cleared'&&<a className={styles.link} href={`/api/v1/member/applications/${encodeURIComponent(record.id)}/documents/${encodeURIComponent(source.id)}`}>Download supporting document</a>}</article>)}</div>}
    {read.data.data.drafts.map(draft=><DraftReview key={draft.id} sourceLabel={read.data?.state==='available'?read.data.data.sources.find(source=>source.id===draft.source.sourceId)?.fileName??'Supporting document':'Supporting document'} draft={draft} record={record} saved={()=>{read.refreshKeepingData();changed();}}/>)}
    <p className="small subtle">Confirming extracted information does not authenticate its source or approve a loan. Missing details can remain unknown for staff follow-up.</p>
  </>}</section>;
}
function UploadForm({applicationId,saved}:{applicationId:string;saved:()=>void}){
  const {client,session}=useMember(),[file,setFile]=useState<File|null>(null),[error,setError]=useState(''),[status,setStatus]=useState(''),input=useRef<HTMLInputElement>(null);
  const command=useCommand<{content:Blob;metadata:Output<'MemberUpload'>},Output<'MemberSource'>>();
  useUnsavedChanges(Boolean(file)||command.uncertain,command.uncertain);
  async function upload(e:FormEvent){
    e.preventDefault();setError('');if(!file)return;
    const checked=schemas.MemberUpload.safeParse({fileName:file.name,mediaType:file.type,size:file.size});
    if(!checked.success){setError('Choose a PDF, JPEG or PNG file between 1 byte and 10 MB.');return;}
    const result=await command.submit({content:file,metadata:checked.data},(body,key)=>client.uploadMemberDocument(applicationId,body.content,body.metadata,{idempotencyKey:key,csrfToken:session!.csrfToken}));
    if(result){setStatus(result.state==='quarantined'?'File received. It is awaiting file checks before review.':result.state==='blocked'?'File received but blocked from review. Contact the cooperative.':'File received and cleared for review. Its claims require separate checking.');setFile(null);if(input.current)input.current.value='';saved();}
  }
  return <form className={styles.form} onSubmit={e=>void upload(e)}><CommandError error={error||command.error}/>{status&&<Notice role="status">{status}</Notice>}<fieldset disabled={command.saving||command.uncertain} className="stack"><legend>Add a document</legend><div className="field"><label htmlFor={`document-${applicationId}`}>Choose a supporting document</label><input ref={input} id={`document-${applicationId}`} type="file" accept="application/pdf,image/jpeg,image/png" onChange={e=>{setFile(e.target.files?.[0]??null);setError('');setStatus('');}}/><p className="small subtle">PDF, JPEG or PNG, up to 10 MB. Use an approved alternative or ask staff for assistance if needed.</p></div><details><summary>Use my phone camera</summary><label className={styles.link} htmlFor={`camera-${applicationId}`}>Take a document photo</label><input id={`camera-${applicationId}`} type="file" accept="image/jpeg,image/png" capture="environment" onChange={e=>setFile(e.target.files?.[0]??null)}/></details>{file&&<p>Selected: {file.name}</p>}</fieldset><Button type="submit" disabled={command.saving||!file}>{command.saving?'Uploading…':command.uncertain?'Retry same submission':'Upload document'}</Button></form>;
}
function DraftReview({draft,record,saved,sourceLabel}:{sourceLabel:string;draft:Output<'AiDraft'>;record:Output<'MemberApplication'>;saved:()=>void}){
  const {client,session}=useMember();
  const [action,setAction]=useState<'confirm'|'correct'|'not_applicable'>('confirm'),[unknown,setUnknown]=useState(draft.value.availability==='unavailable'),[amount,setAmount]=useState(draft.value.availability==='recorded'?`${Math.trunc(draft.value.amountCentavos/100)}.${String(draft.value.amountCentavos%100).padStart(2,'0')}`:''),[date,setDate]=useState(''),[reason,setReason]=useState(''),[error,setError]=useState(''),[status,setStatus]=useState('');
  const command=useCommand<Output<'DraftConfirmation'>,Output<'CommandReceipt'>>();
  const currentInput=JSON.stringify({action,unknown,amount,date,reason}),[savedInput,setSavedInput]=useState(currentInput);
  useUnsavedChanges(currentInput!==savedInput||command.uncertain,command.uncertain);
  async function save(e:FormEvent){
    e.preventDefault();setError('');let value:Output<'AiDraft'>['value'];
    if(unknown||action==='not_applicable')value={availability:'unavailable',reason};
    else try{value={availability:'recorded',amountCentavos:parsePesoInput(amount)};}catch{setError('Enter a nonnegative PHP amount with no more than two decimal places.');return;}
    const data={draftId:draft.id,sourceId:draft.source.sourceId,sourceVersion:draft.source.sourceVersion,action,value,effectiveDate:date||null,reason};
    const result=await command.submit(data,(body,key)=>client.confirmMemberDraft(record.id,body,{version:record.version,idempotencyKey:key,csrfToken:session!.csrfToken}));
    if(result){setSavedInput(currentInput);setStatus('Your response was saved for review. It does not independently verify the source.');saved();}
  }
  return <ResponseCard title={draft.question} origin={draft.origin==='model'?'AI draft':draft.origin==='template'?'Template':'Simulated suggestion'} status="Needs your check"><dl><dt>Proposed amount</dt><dd>{draft.value.availability==='recorded'?<Money value={draft.value.amountCentavos}/>:<>Unavailable · {draft.value.reason}</>}</dd></dl><ResponseSource label={sourceLabel} page={draft.source.page} excerpt={draft.source.excerpt} href={`#source-${draft.source.sourceId}`}/><form className={styles.form} onSubmit={e=>void save(e)}><CommandError error={error||command.error} fields={command.fields}/>{status&&<Notice role="status">{status}</Notice>}<fieldset disabled={command.saving||command.uncertain} className="stack"><legend>Check this suggestion</legend><div className="field"><label htmlFor={`action-${draft.id}`}>Your response</label><select id={`action-${draft.id}`} value={action} onChange={e=>setAction(e.target.value as typeof action)}><option value="confirm">Confirm the information</option><option value="correct">Correct the information</option><option value="not_applicable">Not applicable to my circumstances</option></select></div>{action!=='not_applicable'&&<><label className={styles.check}><input type="checkbox" checked={unknown} onChange={e=>setUnknown(e.target.checked)}/>The amount is not known yet</label>{!unknown&&<div className="field"><label htmlFor={`amount-${draft.id}`}>Amount (PHP)</label><input id={`amount-${draft.id}`} required inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></div>}<div className="field"><label htmlFor={`date-${draft.id}`}>Relevant date, if known</label><input id={`date-${draft.id}`} type="date" value={date} onChange={e=>setDate(e.target.value)}/><p className="small subtle">Leave blank if unknown. Staff will need the date before this can support a dated assessment.</p></div></>}<div className="field"><label htmlFor={`reason-${draft.id}`}>What should staff know?</label><textarea id={`reason-${draft.id}`} required maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)}/></div><label className={styles.check}><input type="checkbox" required/>I checked this suggestion against my circumstances and the source shown.</label></fieldset><Button type="submit" disabled={command.saving}>{command.saving?'Saving…':command.uncertain?'Retry same submission':'Save my response'}</Button></form></ResponseCard>;
}
export function OptionsPanel({applicationId,version}:{applicationId:string;version:number}){
  const {client}=useMember(),load=useCallback((signal:AbortSignal)=>client.getMemberOptions(applicationId,{signal}),[client,applicationId]),read=useResource(load,version);
  return <section className={`panel panel-body ${styles.section}`} aria-label="Repayment options"><h2>Repayment options</h2><p>Only checked, permitted options are shown. An option is not a loan approval.</p><ReadState {...read}/>{read.data?.state==='unavailable'?<p>{read.data.message}</p>:read.data?.state==='available'&&<>{read.data.data.filter(item=>item.offer.available).length===0?<p>No checked options are available yet.</p>:read.data.data.filter(item=>item.offer.available).map(option=><OptionSummary key={option.offer.id} option={option}/>)}</>}</section>;
}
export { default as DecisionPanel } from './MemberDecisionTerms';
