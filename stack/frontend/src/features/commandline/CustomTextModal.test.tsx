import { render, screen } from '@testing-library/react';
import '@/i18n';
import { useUi } from '@/store/ui';
import { CustomTextModal } from './CustomTextModal';

beforeEach(() => {
  useUi.setState({ customTextOpen: false });
});

describe('CustomTextModal', () => {
  it('says that pasted text stays on this device', () => {
    useUi.setState({ customTextOpen: true });
    render(<CustomTextModal />);
    expect(screen.getByText('Pasted text stays on this device. It is never sent to the server.')).toBeInTheDocument();
  });
});
