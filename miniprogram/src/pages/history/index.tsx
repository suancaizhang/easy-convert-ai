import { useCallback, useRef, useState } from 'react'
import Taro, { useDidShow } from '@tarojs/taro'
import { Button, Text, View } from '@tarojs/components'
import { deleteDocument, deleteTask, cancelTask, fetchHistory } from '../../api'
import { STATUS_TEXT, TASK_LABEL } from '../../conversions'
import type { HistoryItem } from '../../types'
import './index.scss'

export default function History() {
  const [items, setItems] = useState<HistoryItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [retryPage, setRetryPage] = useState(1)

  const [total, setTotal] = useState(0)
  const [nextPage, setNextPage] = useState(1)
  const requestId = useRef(0)
  const inFlight = useRef(false)

  const load = useCallback(async (page = 1) => {
    if (page !== 1 && inFlight.current) return
    const id = ++requestId.current
    inFlight.current = true
    setLoading(true)
    setError('')
    try {
      const response = await fetchHistory(page, 50)
      if (id !== requestId.current) return
      setItems((current) => page === 1 ? response.items : [...current, ...response.items])
      setTotal(response.total)
      setNextPage(response.page + 1)
    } catch {
      if (id === requestId.current) {
        setError('加载失败，请检查网络后重试')
        setRetryPage(page)
      }
    } finally {
      if (id === requestId.current) {
        inFlight.current = false
        setLoading(false)
      }
    }
  }, [])

  useDidShow(() => { void load() })

  const openItem = (it: HistoryItem) => {
    if (!it.task_id) {
      Taro.showToast({ title: '该记录暂无处理任务', icon: 'none' })
      return
    }
    Taro.navigateTo({ url: `/pages/result/index?id=${it.task_id}` })
  }

  const removeItem = async (it: HistoryItem) => {
    try {
      const answer = await Taro.showModal({ title: '删除记录', content: '将删除转换结果及未被其他任务使用的源文件，是否继续？' })
      if (!answer.confirm) return
      if (it.task_id) await deleteTask(it.task_id)
      else await deleteDocument(it.id)
      load()
    } catch (e) {
      Taro.showToast({ title: (e as Error).message, icon: 'none' })
    }
  }

  const formatTime = (iso: string) => (iso ? iso.replace('T', ' ').slice(0, 16) : '')

  return (
    <View className='page'>
      {error && <View className='card'><Text>{error}</Text><Button onClick={() => load(retryPage)}>重试</Button></View>}
      {loading && items.length === 0 ? (
        <Text className='empty'>加载中…</Text>
      ) : items.length === 0 ? (
        <View className='empty-wrap'>
          <Text className='empty'>{error ? '暂时无法获取转换记录' : '还没有转换记录'}</Text>
          <Button className='btn-primary btn-go-home' onClick={() => Taro.switchTab({ url: '/pages/index/index' })}>
            去转换
          </Button>
        </View>
      ) : (
        items.map((it) => (
          <View key={it.id} className='card row' onClick={() => openItem(it)}>
            <View className='row-main'>
              <Text className='row-name'>{it.filename}</Text>
              <Text className='row-meta'>
                {it.file_type} · {it.task_type ? TASK_LABEL[it.task_type] || it.task_type : '未处理'} ·{' '}
                {formatTime(it.created_at)}
              </Text>
              {it.task_status ? (
                <Text className={`badge badge-${it.task_status}`}>{STATUS_TEXT[it.task_status]}</Text>
              ) : null}
            </View>
            {it.task_status === 'waiting' && <Button size='mini' onClick={async (e) => {
              e.stopPropagation()
              try { await cancelTask(it.task_id!); void load() }
              catch (err) { Taro.showToast({ title: (err as Error).message, icon: 'none' }) }
            }}>取消排队</Button>}
            {it.task_status !== 'waiting' && it.task_status !== 'processing' && (
              <Button
                className='row-del'
                size='mini'
                onClick={(e) => {
                  e.stopPropagation()
                  removeItem(it)
                }}
              >
                删除
              </Button>
            )}
          </View>
        ))
      )}
      {items.length < total && (
        <Button className='load-more' loading={loading} disabled={loading} onClick={() => load(nextPage)}>
          加载更多（已显示 {items.length}/{total}）
        </Button>
      )}
    </View>
  )
}
