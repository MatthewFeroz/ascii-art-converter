import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { INITIAL_STATE, reducer, useWebcamState } from './use-webcam-state'

describe('SWITCH_MODE', () => {
  it('sets new mode and resets live, facingMode, error', () => {
    const state = { ...INITIAL_STATE, mode: 'webcam' as const, live: true, error: 'oops' }
    const next = reducer(state, { type: 'SWITCH_MODE', mode: 'upload' })
    expect(next.mode).toBe('upload')
    expect(next.live).toBe(false)
    expect(next.facingMode).toBe('user')
    expect(next.error).toBeNull()
  })

  it('upload→webcam resets live even from a stale live state', () => {
    const staleUploadState = { ...INITIAL_STATE, live: true }
    const next = reducer(staleUploadState, { type: 'SWITCH_MODE', mode: 'webcam' })
    expect(next.mode).toBe('webcam')
    expect(next.live).toBe(false)
  })
})

describe('WEBCAM_STARTED', () => {
  it('sets live true and records facingMode', () => {
    const next = reducer(INITIAL_STATE, { type: 'WEBCAM_STARTED', facingMode: 'environment' })
    expect(next.live).toBe(true)
    expect(next.facingMode).toBe('environment')
  })

  it('clears any existing error', () => {
    const state = { ...INITIAL_STATE, error: 'Camera access denied' }
    const next = reducer(state, { type: 'WEBCAM_STARTED', facingMode: 'user' })
    expect(next.error).toBeNull()
  })
})

describe('WEBCAM_STOPPED', () => {
  it('sets live false and resets facingMode to user', () => {
    const state = { ...INITIAL_STATE, live: true, facingMode: 'environment' as const }
    const next = reducer(state, { type: 'WEBCAM_STOPPED' })
    expect(next.live).toBe(false)
    expect(next.facingMode).toBe('user')
  })
})

describe('WEBCAM_ERROR', () => {
  it('reverts mode to upload, clears live, sets error message', () => {
    const state = { ...INITIAL_STATE, mode: 'webcam' as const, live: true }
    const next = reducer(state, { type: 'WEBCAM_ERROR', message: 'Camera access denied' })
    expect(next.mode).toBe('upload')
    expect(next.live).toBe(false)
    expect(next.facingMode).toBe('user')
    expect(next.error).toBe('Camera access denied')
  })
})

describe('useWebcamState', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('stops the active Live Source when switching back to upload mode', async () => {
    const stop = vi.fn()
    const getUserMedia = vi.fn().mockResolvedValue({
      getTracks: () => [{ stop }],
    })
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    })
    const createElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tagName, options) => {
      if (tagName === 'video') {
        return { play: vi.fn().mockResolvedValue(undefined) } as unknown as HTMLVideoElement
      }

      return createElement(tagName, options)
    })

    const onVideoStream = vi.fn()
    const { result } = renderHook(() => useWebcamState(onVideoStream))

    await act(async () => {
      await result.current.switchMode('webcam')
    })

    await waitFor(() => {
      expect(result.current.state.mode).toBe('webcam')
    })

    await act(async () => {
      await result.current.switchMode('upload')
    })

    expect(stop).toHaveBeenCalledTimes(1)
    expect(onVideoStream).toHaveBeenLastCalledWith(null)
  })
})
