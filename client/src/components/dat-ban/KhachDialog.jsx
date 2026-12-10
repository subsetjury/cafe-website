import Modal from '../Modal.jsx';
import KhachForm from './KhachForm.jsx';

// UC07 mở ngay trong UC05 khi chưa có khách (UC07 «extend» UC05)
export default function KhachDialog({ giaTriDau, onClose, onSaved, onMoHoSoCu }) {
  return (
    <Modal title="Thêm khách hàng mới" onClose={onClose}>
      <KhachForm giaTriDau={giaTriDau} onSaved={onSaved} onCancel={onClose} onMoHoSoCu={onMoHoSoCu} />
    </Modal>
  );
}
