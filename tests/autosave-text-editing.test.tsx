import {useState} from 'react';
import ContentEditable from 'react-contenteditable';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,beforeEach,expect,test,vi} from 'vitest';
import {useEmojiEditableField} from '../src/hooks/useEmojiEditableField';
import {usePresetDirtyState} from '../src/components/PresetMenu/usePresetDirtyState';
import {usePresetAutosave} from '../src/components/PresetMenu/usePresetAutosave';
import {EMPTY_SAVED_PRESET} from '../src/schemas/saved-preset-data';
import {readDraft,recoveryKey} from '../src/storage/recovery-drafts';

const mocks=vi.hoisted(()=>({save:vi.fn(),upload:vi.fn()}));
vi.mock('../src/utility/emojify',()=>({emojify:(value:string)=>value}));
vi.mock('../src/storage/LocalPresetStorage',()=>({LocalPresetStorage:{savePreset:mocks.save}}));
vi.mock('../src/api/upload-preset',()=>({uploadPreset:mocks.upload}));
vi.mock('../src/api/embed-status',()=>({getEmbedSourceRevision:()=> 'a'.repeat(64),rememberEmbedSource:vi.fn()}));
function Editor({field='presetName',mode='local'}:{field?:'presetName'|'presetNotes';mode?:'local'|'cloud'}) {
  const [preset,setPreset]=useState({...structuredClone(EMPTY_SAVED_PRESET),presetName:'Before'});
  const dirty=usePresetDirtyState(preset);
  const autosave=usePresetAutosave({id:'text-qa',mode,account:'staff',preset,isDirty:dirty.isDirty,loaded:true,canEditCloud:false,markClean:dirty.markClean});
  const edit=useEmojiEditableField({value:preset[field],allowMultiline:field==='presetNotes',onCommit:value=>setPreset(previous=>({...previous,[field]:value}))});
  return <><ContentEditable data-testid="field" innerRef={edit.ref} html={edit.html} onFocus={edit.onFocus} onBlur={edit.onBlur} onChange={edit.onChange}/><span>{autosave.label}</span></>;
}
beforeEach(()=>{vi.useFakeTimers();localStorage.clear();mocks.save.mockResolvedValue('text-qa');});
afterEach(()=>{cleanup();vi.useRealTimers();vi.clearAllMocks();localStorage.clear();});
async function advance(ms:number){await act(async()=>{await vi.advanceTimersByTimeAsync(ms);});}
function type(value:string) {
  const field=screen.getByTestId('field');act(()=>field.focus());field.innerHTML=value;
  const node=field.firstChild!;const selection=window.getSelection()!;const range=document.createRange();range.setStart(node,3);range.collapse(true);selection.removeAllRanges();selection.addRange(range);
  fireEvent.input(field);
  return {field,node,selection};
}
test.each(['presetName','presetNotes'] as const)('%s autosaves before blur and retains browser text/caret',async field=>{
  render(<Editor field={field}/>);
  const {field:element,node,selection}=type('Typed text');
  expect(screen.getByText('Unsaved changes')).toBeTruthy();
  expect(element.innerHTML).toBe('Typed text');expect(selection.anchorNode).toBe(node);expect(selection.anchorOffset).toBe(3);
  await advance(1000);
  expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({[field]:'Typed text'}),'text-qa');
  expect(document.activeElement).toBe(element);expect(screen.getByText('Saved')).toBeTruthy();
  act(()=>element.blur());await advance(1500);expect(mocks.save).toHaveBeenCalledTimes(1);
});
test('typing resets the debounce and a focused cloud note enters its recovery draft',async()=>{
  render(<Editor field="presetNotes" mode="cloud"/>);
  type('First note');await advance(900);type('Latest note');await advance(900);
  expect(readDraft(recoveryKey('cloud','text-qa','staff'))).toBeUndefined();
  await advance(100);
  expect(readDraft(recoveryKey('cloud','text-qa','staff'))?.snapshot.presetNotes).toBe('Latest note');
  expect(mocks.upload).not.toHaveBeenCalled();
});
