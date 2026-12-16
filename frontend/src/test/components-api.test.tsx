import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axios from 'axios'
import { describe, expect, it, vi } from 'vitest'

import { apiClient } from '@/api/client'
import { Pagination } from '@/components/common/Pagination'
import { StatusBadge } from '@/components/common/StatusBadge'
import { formatBytes, getApiErrorMessage } from '@/utils/format'
import { tokenStorage } from '@/utils/tokenStorage'

describe('Reusable Components & API Utilities', () => {
  it('renders StatusBadge labels cleanly', () => {
    render(<StatusBadge value="IN_PROGRESS" />)
    expect(screen.getByText('IN PROGRESS')).toBeInTheDocument()
  })

  it('handles Pagination controls and callbacks', async () => {
    const user = userEvent.setup()
    const onPageChange = vi.fn()
    render(<Pagination page={2} pageSize={20} totalCount={45} onPageChange={onPageChange} />)

    expect(screen.getByText(/page 2 of 3/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /previous/i }))
    expect(onPageChange).toHaveBeenCalledWith(1)
    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(onPageChange).toHaveBeenCalledWith(3)
  })

  it('formats byte sizes and extracts backend error envelope messages', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1048576)).toBe('1.0 MB')

    const fakeAxiosError = {
      isAxiosError: true,
      message: 'Request failed',
      response: {
        data: {
          error: {
            code: 'validation_error',
            message: 'Validation or request error.',
            details: { domain: ['A website with this domain already exists.'] },
          },
        },
      },
    }
    vi.spyOn(axios, 'isAxiosError').mockReturnValue(true)
    expect(getApiErrorMessage(fakeAxiosError)).toBe(
      'domain: A website with this domain already exists.',
    )
    vi.restoreAllMocks()
  })

  it('clears tokens and rejects when 401 occurs without a refresh token', async () => {
    tokenStorage.setAccessToken('expired-token')
    tokenStorage.setRefreshToken(null)

    const adapter = vi.fn().mockRejectedValue({
      config: { url: '/clients/', headers: {} },
      response: { status: 401 },
      isAxiosError: true,
    })
    const prevAdapter = apiClient.defaults.adapter
    apiClient.defaults.adapter = adapter

    await expect(apiClient.get('/clients/')).rejects.toBeDefined()
    expect(tokenStorage.getAccessToken()).toBeNull()

    apiClient.defaults.adapter = prevAdapter
  })
})
