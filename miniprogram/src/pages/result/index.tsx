import { useEffect, useRef, useState } from 'react'
import Taro, { useRouter } from '@tarojs/taro'
import { Button, Text, View } from '@tarojs/components'
import { downloadTaskFile, taskPages, taskStatus } from '../../api'
import { ApiError } from '../../api/client'
import { STATUS_TEXT, TASK_LABEL } from '../../conversions'
import { openDocument, previewImages, readTextFile } from '../../utils/wechat'
import type { PagesInfo, TaskStatus } from '../../types'
import './index.scss'

const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp']
const TEXT_EXTS = ['txt', 'md', 'csv']
const POLL_INTERVAL = 3000

export default function Result() {
  const router = useRouter()
  const taskId = (router.params.id || '') as string
  const [status, setStatus] = useState<TaskStatus | null>(null)
  const [pages, setPages] = useState<PagesInfo | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const timer = useRef<NodeJS.Timeout>()

  useEffect(() => {
    let alive = true
    let failures = 0
    const started = Date.now()
    setError('')
    setStatus(null)
    setPages(null)
    setText('')

    const tick = async () => {
      let finished = false
      if (!taskId) { setError('缺少任务编号，请从历史记录重新打开'); return }
      try {
        const s = await taskStatus(taskId)
        if (!alive) return
        setStatus(s)
        if (s.status === 'success') {
          const p = await taskPages(taskId)
          if (!alive) return
          setPages(p)
          finished = true
        } else if (s.status === 'failed') {
          finished = true
        }
        failures = 0
      } catch (e) {
        failures += 1
        finished = (e instanceof ApiError && [400, 401, 403, 404, 410, 422].includes(e.statusCode)) || failures >= 3
        if (alive && finished) setError((e as Error).message || '连接失败，请重试')
      }
      if (alive && !finished && Date.now() - started > 10 * 60 * 1000) {
        finished = true
        setError('等待时间较长，已暂停刷新。任务仍可在后台处理，请稍后查看历史记录。')
      }
      if (alive && !finished) {
        timer.current = setTimeout(tick, POLL_INTERVAL)
      }
    }

    tick()
    return () => {
      alive = false
      clearTimeout(timer.current)
    }
  }, [taskId, retry])

  const renderText = async (pageIndex?: number) => {
    const tmp = await downloadTaskFile(taskId, pageIndex)
    setText(await readTextFile(tmp))
  }

  const renderImages = async (pageIndex?: number) => {
    const tmp = await downloadTaskFile(taskId, pageIndex ?? 0)
    await previewImages([tmp], 0)
  }

  const renderDocument = async (pageIndex?: number) => {
    const tmp = await downloadTaskFile(taskId, pageIndex)
    const ext = pages?.ext || ''
    await openDocument(tmp, ext)
  }

  const openOutput = async (pageIndex?: number) => {
    if (busy || !pages) return
    setBusy(true)
    try {
      const ext = pages.ext
      if (TEXT_EXTS.includes(ext)) await renderText(pageIndex)
      else if (IMAGE_EXTS.includes(ext)) await renderImages(pageIndex)
      else await renderDocument(pageIndex)
    } catch (e) {
      Taro.showToast({ title: (e as Error).message, icon: 'none' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <View className='page'>
      {error && <View className='card'><Text>{error}</Text><Button onClick={() => setRetry(value => value + 1)}>重新查询</Button></View>}
      {!status ? (
        <Text className='empty'>{error ? '暂时无法获取任务状态' : '加载中…'}</Text>
      ) : (
        <View className='card status-card'>
          <Text className='status-label'>
            {status.task_type ? TASK_LABEL[status.task_type] || status.task_type : ''}
          </Text>
          <Text className={`status-value status-${status.status}`}>
            {STATUS_TEXT[status.status] || status.status}
          </Text>
          {status.status === 'processing' || status.status === 'waiting' ? (
            <Text className='status-hint'>转换中，请稍候…（可稍后到“历史”查看）</Text>
          ) : null}
          {status.status === 'failed' ? (
            <Text className='status-error'>
              {status.error_code ? `[${status.error_code}] ` : ''}
              {status.error_message || '处理失败'}
            </Text>
          ) : null}
        </View>
      )}

      {pages && (
        <View className='card actions'>
          <Button className='btn-primary btn-block' loading={busy} onClick={() => openOutput()}>
            {IMAGE_EXTS.includes(pages.ext) ? (pages.total > 1 ? '预览第 1 张图片' : '预览结果图片') : '打开结果文档'}
          </Button>
          {pages.total > 0 && <Text className='pages-hint'>共 {pages.total} 个输出文件</Text>}
          {pages.total > 1 && (
            <View className='page-list'>
              {Array.from({ length: pages.total }, (_, i) => (
                <View key={i} className='page-item' onClick={() => openOutput(i)}>
                  <Text>第 {i + 1} 个 · 查看</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {text ? (
        <View className='card text-card'>
          <Text selectable className='text-body'>
            {text}
          </Text>
          <Button
            className='btn-go'
            onClick={() => Taro.setClipboardData({ data: text })}
          >
            复制全文
          </Button>
        </View>
      ) : null}

      <Button className='btn-home' onClick={() => Taro.switchTab({ url: '/pages/index/index' })}>
        返回首页继续转换
      </Button>
    </View>
  )
}
