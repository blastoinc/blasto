// Choices come from the bundled preview. Selecting another day or link
// always dismisses the previous booking message.
export function initial(menu) {
  return { day: menu.days[0], link: menu.links[0], details: false }
}

export function change(state, action) {
  switch (action.type) {
    case 'day':
      return { ...state, day: action.day, details: false }
    case 'link':
      return { ...state, link: action.link, details: false }
    case 'reserve':
      return { ...state, details: state.link.showReserve === true }
    case 'dismiss':
      return { ...state, details: false }
    default:
      throw new Error('Unknown menu action')
  }
}
