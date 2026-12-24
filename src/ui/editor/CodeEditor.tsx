import Editor from '@monaco-editor/react'
import './monacoSetup'

type Props = { value: string; onChange: (code: string) => void }

/** Monaco editor for the controller. Loaded lazily: Monaco is large. */
export default function CodeEditor({ value, onChange }: Props) {
  return (
    <Editor
      height="100%"
      path="file:///controller.js"
      language="javascript"
      theme="vs-dark"
      value={value}
      onChange={(v) => onChange(v ?? '')}
      options={{
        fontSize: 14,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        tabSize: 2,
        automaticLayout: true,
      }}
    />
  )
}
