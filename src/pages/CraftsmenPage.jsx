import { useNavigate } from 'react-router-dom'
import CraftsmenDirectory from '../components/CraftsmenDirectory.jsx'

export default function CraftsmenPage({ craftsmen, user, favorites, onToggleFavorite }) {
  const navigate = useNavigate()

  const bookCraftsman = (craftsman) => {
    if (!user) {
      navigate('/auth', { state: { notice: 'craftsmen.loginToBook' } })
      return
    }
    navigate('/book/' + craftsman.id)
  }

  return (
    <CraftsmenDirectory
      craftsmen={craftsmen}
      user={user}
      favorites={favorites}
      onToggleFavorite={onToggleFavorite}
      onBook={bookCraftsman}
    />
  )
}
