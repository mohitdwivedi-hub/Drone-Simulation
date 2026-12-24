// Bundle Monaco locally (no CDN) and give it its web workers.
import { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor'
import EditorWorker from 'monaco-editor/editor/editor.worker?worker'
import TsWorker from 'monaco-editor/languages/features/typescript/ts.worker?worker'
import { CONTROLLER_DTS } from './controllerApi'

self.MonacoEnvironment = {
  getWorker(_workerId: string, label: string) {
    if (label === 'typescript' || label === 'javascript') return new TsWorker()
    return new EditorWorker()
  },
}

monaco.typescript.javascriptDefaults.setCompilerOptions({
  target: monaco.typescript.ScriptTarget.ES2020,
  allowNonTsExtensions: true,
  checkJs: true,
  noLib: false,
})
monaco.typescript.javascriptDefaults.setDiagnosticsOptions({ noSuggestionDiagnostics: true })
monaco.typescript.javascriptDefaults.addExtraLib(CONTROLLER_DTS, 'file:///drone-controller-api.d.ts')

loader.config({ monaco })
