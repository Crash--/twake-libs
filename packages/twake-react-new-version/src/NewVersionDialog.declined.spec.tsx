import { act, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import { I18n } from 'twake-i18n'

import { NewVersionDialog } from './NewVersionDialog.js'
import { requestVersionCheck } from './version.js'

/** A tab of the app, running build `b1`, the server serving `served` */
const openTab = (
  served: string,
  appName = 'Twake Mail'
): { fetchServed: ReturnType<typeof vi.fn>; close: () => void } => {
  const fetchServed = vi.fn(() => Promise.resolve(served))
  const { unmount } = render(
    <TwakeMuiThemeProvider>
      <I18n lang="en" dictRequire={(): Record<string, unknown> => ({})}>
        <NewVersionDialog
          running="b1"
          appName={appName}
          fetchServed={fetchServed}
          reload={vi.fn()}
        />
      </I18n>
    </TwakeMuiThemeProvider>
  )
  return { fetchServed, close: unmount }
}

const check = async (): Promise<void> => {
  await act(async () => {
    requestVersionCheck()
    await Promise.resolve()
  })
}

const dialog = (): HTMLElement | null => screen.queryByRole('dialog')

const declineIn = async (served: string): Promise<void> => {
  const tab = openTab(served)
  await check()
  await screen.findByRole('dialog')
  await userEvent.click(screen.getByRole('button', { name: 'Not now' }))
  await waitFor(() => expect(dialog()).toBe(null))
  tab.close()
}

afterEach(() => {
  window.localStorage.clear()
})

describe('NewVersionDialog, « Not now » remembered by the browser', () => {
  it('does not offer a build declined in another tab', async () => {
    await declineIn('b2')

    const { fetchServed } = openTab('b2')
    await check()

    expect(fetchServed).toHaveBeenCalled()
    expect(dialog()).toBe(null)
  })

  it('offers the next build in every tab', async () => {
    await declineIn('b2')

    openTab('b3')
    await check()

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('keeps the choice of each app apart', async () => {
    await declineIn('b2')

    openTab('b2', 'Twake Chat')
    await check()

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('still offers the build when the storage cannot be read', async () => {
    await declineIn('b2')
    const getItem = vi
      .spyOn(Storage.prototype, 'getItem')
      .mockImplementation(() => {
        throw new Error('denied')
      })
    try {
      openTab('b2')
      await check()

      expect(await screen.findByRole('dialog')).toBeInTheDocument()
    } finally {
      getItem.mockRestore()
    }
  })

  it('closes the offer of an open tab once another tab declines that build', async () => {
    openTab('b2')
    await check()
    await screen.findByRole('dialog')

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'twake-new-version:declined:Twake Mail',
          newValue: 'b2'
        })
      )
    })

    await waitFor(() => expect(dialog()).toBe(null))
    await check()
    expect(dialog()).toBe(null)
  })

  it('closes the offer when another tab declined the build before this one listened', async () => {
    // The check reads nothing; the decline of another tab lands right after,
    // before the listener, its storage event lost
    const key = 'twake-new-version:declined:Twake Mail'
    let reads = 0
    const getItem = vi
      .spyOn(Storage.prototype, 'getItem')
      .mockImplementation((name: string) => {
        if (name !== key) return null
        reads += 1
        return reads === 1 ? null : 'b2'
      })
    try {
      const { fetchServed } = openTab('b2')
      await check()

      expect(fetchServed).toHaveBeenCalled()
      expect(reads).toBeGreaterThan(0)
      await waitFor(() => expect(dialog()).toBe(null))
    } finally {
      getItem.mockRestore()
    }
  })

  it('keeps the offer when another tab declines another build or app', async () => {
    openTab('b2')
    await check()
    await screen.findByRole('dialog')

    act(() => {
      for (const [key, newValue] of [
        ['twake-new-version:declined:Twake Mail', 'b1'],
        ['twake-new-version:declined:Twake Chat', 'b2']
      ]) {
        window.dispatchEvent(new StorageEvent('storage', { key, newValue }))
      }
    })

    expect(dialog()).toBeInTheDocument()
  })

  it('declines for the tab when the storage refuses the write', async () => {
    const setItem = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new Error('quota')
      })
    try {
      await declineIn('b2')
    } finally {
      setItem.mockRestore()
    }

    openTab('b2')
    await check()

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })
})
