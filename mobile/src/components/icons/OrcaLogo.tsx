import Svg, { Path } from 'react-native-svg'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'

type Props = {
  size?: number
  color?: string
}

export function OrcaLogo({ size = 24, color: colorProp }: Props) {
  const colors = useMobileColors()
  const color = colorProp ?? colors.textPrimary
  const aspectRatio = 52 / 53
  const width = size * aspectRatio
  return (
    <Svg width={width} height={size} viewBox="6 5 52 53">
      <Path
        fill={color}
        d="M54.61 6.826L8.824 26.31A2.5 2.5 0 0 0 8.643 30.825L27.671 40.792A2.1 2.1 0 0 0 30.254 40.281L56.347 9.17A1.5 1.5 0 0 0 54.61 6.826Z"
      />
      <Path
        fill={color}
        d="M55.414 21.903L45.927 55.474A2.5 2.5 0 0 1 41.754 56.562L32.699 47.507A2.1 2.1 0 0 1 32.575 44.672L52.822 20.532A1.5 1.5 0 0 1 55.414 21.903Z"
      />
    </Svg>
  )
}
