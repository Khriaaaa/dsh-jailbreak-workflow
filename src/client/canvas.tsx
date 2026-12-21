/** 非 DSH 桌面宿主打开同一张产品画布，直接使用本机插件的 RPC。 */
import { createRoot } from 'react-dom/client'
import { en, zh } from './i18n.ts'
import { type WorkflowRpc, WorkflowRpcError } from './rpc.ts'
import { ProductCanvas } from './ui/WorkflowView.tsx'

const rpc: WorkflowRpc = {
  async call(endpoint, args) {
    const response = await fetch('/canvas-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Workflow-Canvas': '1' },
      body: JSON.stringify({ endpoint, args }),
      redirect: 'error',
    })
    if (!response.ok) throw new Error(`Canvas HTTP ${response.status}`)
    const result = await response.json()
    if (!result.ok)
      throw new WorkflowRpcError(result.error.code, result.error.message, result.error.details)
    return result.value
  },
}
const root = document.getElementById('root')
if (!root) throw new Error('Missing canvas root')
const locale = navigator.language.toLowerCase().startsWith('zh') ? zh : en
const name = new URLSearchParams(location.search).get('workflow')
if (name) {
  try {
    localStorage.setItem('jailbreak-workflow.last', name)
  } catch {
    /* 关闭浏览器存储时仍可选图。 */
  }
}
createRoot(root).render(
  <ProductCanvas rpc={rpc} t={(key) => locale[key]} sessionId="desktop" openView={() => {}} />,
)
