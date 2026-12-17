import {
  HAPTIC_PRESET,
  type InteractionFeedbackPreset,
  triggerInteractionFeedback,
} from '@present-day/buzz'
import { Carousel } from '@present-day/carousel'
import { Drawer } from '@present-day/drawer'
import { RevealRow, type RevealRowHandle } from '@present-day/reveal-row'
import { ScrollArea } from '@present-day/scroll-area'
import { StrictMode, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MESSAGES, type Message } from './messages'
import './style.css'

const buzz = (preset: InteractionFeedbackPreset) =>
  triggerInteractionFeedback({ preset })

function Row({
  message,
  onOpen,
  onRemove,
}: {
  message: Message
  onOpen: () => void
  onRemove: (verb: string) => void
}) {
  const rowRef = useRef<RevealRowHandle>(null)
  const shownRef = useRef(false)

  return (
    <RevealRow
      ref={rowRef}
      as="li"
      handle={
        <button
          type="button"
          className="more"
          aria-label={`Actions for ${message.from}`}
          onClick={() => {
            if (shownRef.current) rowRef.current?.close()
            else rowRef.current?.reveal('right')
          }}
        >
          ⋯
        </button>
      }
      peekOnHandleTap={false}
      classNames={{ main: 'row' }}
      onRevealChange={(position) => {
        shownRef.current = position !== 'center'
        if (shownRef.current) buzz(HAPTIC_PRESET.LIGHT)
      }}
      left={
        <button
          type="button"
          className="action archive"
          onClick={() => onRemove('Archived')}
        >
          Archive <span className="hidden">{message.from}</span>
        </button>
      }
      right={
        <button
          type="button"
          className="action delete"
          onClick={() => onRemove('Deleted')}
        >
          Delete <span className="hidden">{message.from}</span>
        </button>
      }
    >
      <button type="button" className="open" onClick={onOpen}>
        <strong>{message.from}</strong>
        <span>{message.subject}</span>
      </button>
    </RevealRow>
  )
}

function Reader({
  message,
  open,
  onOpenChange,
}: {
  message: Message
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={message.subject}
      snapPoints={[0.6, 1]}
      defaultSnapPoint={0.6}
      onSnapPointChange={() => buzz(HAPTIC_PRESET.SELECTION)}
    >
      <Drawer.Content className="sheet">
        <Drawer.Handle />
        <header>
          <h2>{message.subject}</h2>
          <button type="button" onClick={() => onOpenChange(false)}>
            Close
          </button>
        </header>
        <ScrollArea className="message" aria-label="Message">
          <Carousel
            aria-label="Photos"
            className="photos"
            onSlideChange={() => buzz(HAPTIC_PRESET.SELECTION)}
          >
            {message.photos.map((photo) => (
              <Carousel.Slide key={photo.name} className="photo">
                <div
                  role="img"
                  aria-label={photo.name}
                  style={{ background: photo.background }}
                />
              </Carousel.Slide>
            ))}
            <div className="photo-controls">
              <Carousel.Prev>‹</Carousel.Prev>
              <Carousel.Markers classNames={{ list: 'markers' }} />
              <Carousel.Next>›</Carousel.Next>
            </div>
          </Carousel>
          <div className="body">
            {message.body.map((line) => (
              <p key={line}>{line}</p>
            ))}
            <button
              type="button"
              className="reply"
              onClick={() => {
                buzz(HAPTIC_PRESET.SUCCESS)
                onOpenChange(false)
              }}
            >
              Reply to {message.from}
            </button>
          </div>
        </ScrollArea>
      </Drawer.Content>
    </Drawer>
  )
}

function Inbox() {
  const [messages, setMessages] = useState(MESSAGES)
  const [reading, setReading] = useState(MESSAGES[0] as Message)
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState('')
  const listRef = useRef<HTMLUListElement>(null)

  const remove = (index: number, verb: string) => {
    const message = messages[index] as Message
    buzz(HAPTIC_PRESET.MEDIUM)
    setStatus(`${verb} ${message.from}`)
    // The focused button goes with its row, so focus moves to the next one.
    const rows = listRef.current?.querySelectorAll<HTMLElement>('.open')
    ;(rows?.[index + 1] ?? rows?.[index - 1])?.focus({ preventScroll: true })
    setMessages(messages.filter(({ id }) => id !== message.id))
  }

  return (
    <main>
      <h1>Inbox</h1>
      <output>{status}</output>
      <ScrollArea className="inbox" aria-label="Messages">
        <ul ref={listRef}>
          {messages.map((message, index) => (
            <Row
              key={message.id}
              message={message}
              onOpen={() => {
                setReading(message)
                setOpen(true)
              }}
              onRemove={(verb) => remove(index, verb)}
            />
          ))}
        </ul>
      </ScrollArea>
      <Reader message={reading} open={open} onOpenChange={setOpen} />
    </main>
  )
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <Inbox />
  </StrictMode>,
)
