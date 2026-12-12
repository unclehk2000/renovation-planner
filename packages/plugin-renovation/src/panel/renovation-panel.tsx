import { PanelSection } from '@pascal-app/editor'
import { S } from '../strings'
import { DefaultsSection } from './defaults-section'
import { RoomsSection } from './rooms-section'
import { ShoppingSection } from './shopping-section'

export default function RenovationPanel() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <PanelSection title={S.roomsSection}>
        <RoomsSection />
      </PanelSection>
      <PanelSection title={S.shoppingSection}>
        <ShoppingSection />
      </PanelSection>
      <PanelSection defaultExpanded={false} title={S.defaultsSection}>
        <DefaultsSection />
      </PanelSection>
    </div>
  )
}
