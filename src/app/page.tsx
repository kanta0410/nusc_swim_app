import { redirect } from 'next/navigation'
import { getSession } from './actions'

export default async function Home() {
  const session = await getSession()

  if (session) {
    if (session.role === 'admin') {
      redirect('/admin')
    } else {
      redirect('/student')
    }
  }

  redirect('/login')
}
