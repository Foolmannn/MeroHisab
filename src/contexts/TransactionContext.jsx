import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react'
import { useAuth } from './AuthContext'
import { ensureCategory, ensureDefaultCategories, listCategories } from '../services/categories'
import {
  createTransaction,
  deleteTransaction as deleteTransactionService,
  listTransactions,
  updateTransaction as updateTransactionService,
} from '../services/transactions'
import {
  createLoan,
  deleteLoan,
  listLoans,
  updateLoan,
} from '../services/loans'
import { createRecurringRule, processDueRecurring } from '../services/recurring'
import { deleteAllFinancialData, updateProfile as updateProfileService } from '../services/profiles'

const TransactionContext = createContext(null)

function sortTransactions(list) {
  return [...list].sort((a, b) => {
    const dateDiff = new Date(b.date) - new Date(a.date)
    if (dateDiff !== 0) return dateDiff
    return new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  })
}

export const TransactionProvider = ({ children }) => {
  const { user, profile, refreshProfile } = useAuth()
  const [transactions, setTransactions] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [notifications, setNotifications] = useState([])
  // ML queries subscribe to this instead of being wired into every mutation.
  const [dataRevision, setDataRevision] = useState(0)

  const bumpDataRevision = useCallback(() => {
    setDataRevision((value) => value + 1)
  }, [])

  const [currency, setCurrency] = useState(() => {
    return localStorage.getItem('app_currency') || 'रू'
  })

  useEffect(() => {
    if (profile?.currency) {
      setCurrency(profile.currency)
      localStorage.setItem('app_currency', profile.currency)
    }
  }, [profile?.currency])

  const refreshData = useCallback(
    async ({ runRecurring = false } = {}) => {
      if (!user) {
        setTransactions([])
        setCategories([])
        bumpDataRevision()
        return
      }

      setLoading(true)
      setError(null)

      try {
        if (runRecurring) {
          try {
            await processDueRecurring()
          } catch (recurringError) {
            console.warn('Recurring expense processing failed', recurringError)
          }
        }

        const [nextTransactions, nextLoans, nextCategories] = await Promise.all([
          listTransactions(user.id),
          listLoans(user.id),
          ensureDefaultCategories(user.id),
        ])

        setTransactions(sortTransactions([...nextTransactions, ...nextLoans]))
        setCategories(nextCategories)
        bumpDataRevision()
      } catch (loadError) {
        console.error('Failed to load financial data', loadError)
        setError(loadError)
      } finally {
        setLoading(false)
      }
    },
    [user, bumpDataRevision],
  )

  useEffect(() => {
    refreshData({ runRecurring: true })
  }, [refreshData])

  const addNotification = (text, type = 'info') => {
    const newNotif = {
      id: Date.now(),
      text,
      type,
      time: 'Just now',
      read: false,
    }
    setNotifications((prev) => [newNotif, ...prev])
  }

  // Due-date reminders for pending debt.
  useEffect(() => {
    const today = new Date().toISOString().split('T')[0]

    transactions.forEach((t) => {
      const isPendingDebt =
        (t.type === 'lend' || t.type === 'borrow') && t.status === 'Pending'
      const dueDate = t.type === 'borrow' ? t.dueDate : t.returnDate

      if (isPendingDebt && dueDate === today) {
        setNotifications((prev) => {
          const alreadyNotified = prev.find((n) => n.txnId === t.id)
          if (alreadyNotified) return prev

          return [
            {
              id: Date.now() + t.id,
              txnId: t.id,
              text: `Reminder: ${t.person}'s ${t.type} of ${currency} ${t.amount} is due today!`,
              type: 'warning',
              time: 'Just now',
              read: false,
            },
            ...prev,
          ]
        })
      }
    })
  }, [transactions, currency])

  const addTransaction = async (newTransaction) => {
    if (!user) throw new Error('You must be signed in to add a transaction.')

    try {
      setError(null)
      let created

      if (newTransaction.type === 'lend' || newTransaction.type === 'borrow') {
        created = await createLoan(user.id, newTransaction)
        setTransactions((prev) => sortTransactions([created, ...prev]))
        bumpDataRevision()
        return created
      }

      created = await createTransaction(user.id, newTransaction)

      if (newTransaction.isRecurring) {
        await createRecurringRule(user.id, {
          amount: newTransaction.amount,
          categoryId: created.categoryId,
          note: newTransaction.note || '',
          frequency: newTransaction.frequency || 'monthly',
          startDate: newTransaction.date,
        })

        try {
          await processDueRecurring()
        } catch (recurringError) {
          console.warn('Recurring expense processing failed', recurringError)
        }

        await refreshData()
        return created
      }

      setTransactions((prev) => sortTransactions([created, ...prev]))
      const nextCategories = await listCategories(user.id)
      setCategories(nextCategories)
      bumpDataRevision()
      return created
    } catch (writeError) {
      console.error('Failed to add transaction', writeError)
      setError(writeError)
      throw writeError
    }
  }

  const updateTransaction = async (id, updatedFields) => {
    if (!user) throw new Error('You must be signed in to update a transaction.')
    const existing = transactions.find((item) => item.id === id)
    if (!existing) throw new Error('Transaction not found.')

    try {
      setError(null)
      let updated

      if (existing.kind === 'loan') {
        updated = await updateLoan(id, {
          ...updatedFields,
          type: existing.type,
        })
      } else {
        const patch = { ...updatedFields }

        if (updatedFields.category) {
          const category = await ensureCategory(
            user.id,
            updatedFields.category,
            existing.type,
          )
          patch.categoryId = category.id
          delete patch.category
        }

        updated = await updateTransactionService(id, patch)
      }

      setTransactions((prev) =>
        sortTransactions(
          prev.map((item) => (item.id === id ? updated : item)),
        ),
      )
      bumpDataRevision()
      return updated
    } catch (writeError) {
      console.error('Failed to update transaction', writeError)
      setError(writeError)
      throw writeError
    }
  }

  const deleteTransaction = async (id) => {
    const existing = transactions.find((item) => item.id === id)

    try {
      setError(null)
      if (existing?.kind === 'loan') {
        await deleteLoan(id)
      } else {
        await deleteTransactionService(id)
      }
      setTransactions((prev) => prev.filter((item) => item.id !== id))
      bumpDataRevision()
    } catch (writeError) {
      console.error('Failed to delete transaction', writeError)
      setError(writeError)
      throw writeError
    }
  }

  const updateCurrency = async (symbol) => {
    setCurrency(symbol)
    localStorage.setItem('app_currency', symbol)
    if (user) {
      await updateProfileService(user.id, { currency: symbol })
      await refreshProfile()
      bumpDataRevision()
    }
  }

  const clearAllData = async (pin) => {
    if (!user) return
    await deleteAllFinancialData(pin)
    setTransactions([])
    setNotifications([])
    bumpDataRevision()
  }

  return (
    <TransactionContext.Provider
      value={{
        transactions,
        categories,
        loading,
        error,
        dataRevision,
        notifyDataChanged: bumpDataRevision,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        currency,
        setCurrency,
        setTransactions,
        updateCurrency,
        notifications,
        setNotifications,
        addNotification,
        refreshData,
        clearAllData,
      }}
    >
      {children}
    </TransactionContext.Provider>
  )
}

export const useTransactions = () => {
  const context = useContext(TransactionContext)
  if (!context) {
    throw new Error('useTransactions must be used inside TransactionProvider')
  }
  return context
}
