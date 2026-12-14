import { withCarIllustration } from '../../../shared/carIllustrations.mjs';
import { CAR_PLACEHOLDER } from '../../../shared/carDefaults.mjs';

// Bộ dữ liệu mẫu cho đồ án; giá, cấu hình và tiện nghi cần chỉnh theo xe thật.
const city = ['Điều hòa', 'Kết nối Bluetooth', 'Cổng sạc USB', 'Túi khí an toàn'];
const comfort = [...city, 'Camera lùi', 'Màn hình giải trí'];
const rows = [
  ['hyundai-grand-i10', 'Hyundai Grand i10 Hatchback', 'Hyundai', 'Hatchback', 5, 450000, 'Xăng',
    'Gọn gàng cho những chuyến đi trong thành phố, Hyundai Grand i10 Hatchback phù hợp với lịch trình cá nhân hoặc gia đình nhỏ. Khoang xe vừa đủ cho hành lý gọn nhẹ, thuận tiện khi di chuyển giữa các điểm tham quan ở Quy Nhơn.', city],
  ['kia-morning', 'Kia Morning', 'Kia', 'Hatchback', 5, 450000, 'Xăng',
    'Kia Morning dành cho những hành trình ngắn, từ đi làm đến khám phá quán ăn và những con đường ven biển. Kiểu dáng nhỏ gọn cùng mức thuê mẫu dễ tiếp cận giúp bạn chủ động lên kế hoạch cho chuyến đi.', city],
  ['suzuki-swift', 'Suzuki Swift', 'Suzuki', 'Hatchback', 5, 600000, 'Xăng',
    'Suzuki Swift mang phong cách trẻ trung cho những chuyến đi cùng bạn bè. Không gian phù hợp với nhóm nhỏ, thuận tiện cho lịch trình khám phá thành phố và các điểm dừng ven biển với hành lý vừa phải.', comfort],
  ['mazda2-hatchback', 'Mazda2 Hatchback', 'Mazda', 'Hatchback', 5, 600000, 'Xăng',
    'Mazda2 Hatchback là gợi ý cho người thích một chiếc xe gọn gàng và có phong cách. Phù hợp với chuyến đi của cặp đôi hoặc nhóm nhỏ, từ dạo phố đến những buổi nghỉ ngắn ngày quanh Quy Nhơn.', comfort],
  ['toyota-vios', 'Toyota Vios', 'Toyota', 'Sedan', 5, 600000, 'Xăng',
    'Toyota Vios đáp ứng những nhu cầu quen thuộc như đi công tác, đưa đón người thân và du lịch gia đình. Khoang hành khách cùng cốp riêng phù hợp với lịch trình của nhóm nhỏ và hành lý cho chuyến đi ngắn ngày.', comfort],
  ['hyundai-accent', 'Hyundai Accent', 'Hyundai', 'Sedan', 5, 600000, 'Xăng',
    'Hyundai Accent là lựa chọn cho những chuyến đi linh hoạt trong thành phố và các khu vực lân cận. Bạn có thể chủ động tự lái theo lịch trình riêng hoặc chọn tài xế để dành thời gian nghỉ ngơi cùng người thân.', comfort],
  ['honda-city', 'Honda City', 'Honda', 'Sedan', 5, 700000, 'Xăng',
    'Honda City phù hợp cho lịch trình công tác kết hợp nghỉ ngơi và những chuyến đi cùng gia đình nhỏ. Phong cách sedan gọn gàng giúp bạn dễ sắp xếp các điểm đón, điểm dừng và hành lý trong hành trình.', comfort],
  ['mazda3-sedan', 'Mazda3 Sedan', 'Mazda', 'Sedan', 5, 850000, 'Xăng',
    'Mazda3 Sedan hướng đến những chuyến đi đề cao sự thoải mái và phong cách. Phù hợp để gặp gỡ đối tác, dự sự kiện hoặc cùng người thân tận hưởng một kỳ nghỉ ngắn với lịch trình riêng.', comfort],
  ['toyota-camry', 'Toyota Camry', 'Toyota', 'Sedan', 5, 1300000, 'Xăng',
    'Toyota Camry là gợi ý cho chuyến công tác, đón khách hoặc những dịp cần một chiếc sedan chỉn chu. Chọn thuê kèm tài xế để thư thả trong hành trình, hoặc tự lái để chủ động sắp xếp thời gian.', comfort],
  ['toyota-raize', 'Toyota Raize', 'Toyota', 'SUV', 5, 650000, 'Xăng',
    'Toyota Raize phù hợp với người muốn một mẫu SUV nhỏ cho lịch trình thành phố và những chuyến đi gần. Không gian dành cho nhóm nhỏ, thuận tiện khi kết hợp nhiều điểm tham quan trong ngày.', comfort],
  ['kia-seltos', 'Kia Seltos', 'Kia', 'SUV', 5, 800000, 'Xăng',
    'Kia Seltos dành cho những hành trình cuối tuần cùng gia đình hoặc bạn bè. Kiểu xe SUV 5 chỗ giúp bạn cân đối giữa chỗ ngồi và hành lý khi khám phá Quy Nhơn cùng các khu vực lân cận.', comfort],
  ['hyundai-creta', 'Hyundai Creta', 'Hyundai', 'SUV', 5, 800000, 'Xăng',
    'Hyundai Creta là gợi ý cho chuyến đi gia đình nhỏ với lịch trình linh hoạt. Từ di chuyển trong thành phố đến nghỉ dưỡng ven biển, bạn có thể chọn ngày thuê và hình thức nhận xe phù hợp với kế hoạch.', comfort],
  ['toyota-corolla-cross', 'Toyota Corolla Cross', 'Toyota', 'SUV', 5, 950000, 'Xăng',
    'Toyota Corolla Cross phù hợp với những chuyến nghỉ ngắn ngày và hành trình công tác kết hợp du lịch. Không gian 5 chỗ dành cho nhóm nhỏ, dễ sắp xếp hành lý và các điểm dừng theo nhu cầu.', comfort],
  ['mazda-cx5', 'Mazda CX-5', 'Mazda', 'SUV', 5, 1000000, 'Xăng',
    'Mazda CX-5 phù hợp với gia đình muốn dành nhiều thời gian cho hành trình. Lên kế hoạch cho chuyến đi ven biển, thăm người thân hoặc nghỉ dưỡng cuối tuần với lựa chọn tự lái và có tài xế.', comfort],
  ['honda-crv', 'Honda CR-V', 'Honda', 'SUV', 7, 1200000, 'Xăng',
    'Honda CR-V là gợi ý SUV cho gia đình hoặc nhóm bạn cần thêm chỗ ngồi. Khi đi đủ người, nên cân đối lượng hành lý để chuyến đi thoải mái hơn; bạn có thể trao đổi nhu cầu cụ thể trước khi nhận xe.', comfort],
  ['mitsubishi-xpander', 'Mitsubishi Xpander', 'Mitsubishi', 'MPV', 7, 800000, 'Xăng',
    'Mitsubishi Xpander hướng đến những chuyến đi đông người, từ du lịch gia đình đến thăm người thân. Không gian 7 chỗ giúp cả nhóm cùng di chuyển; hãy trao đổi trước nếu cần mang nhiều vali hoặc đồ dùng.', comfort],
  ['toyota-veloz-cross', 'Toyota Veloz Cross', 'Toyota', 'MPV', 7, 850000, 'Xăng',
    'Toyota Veloz Cross phù hợp với gia đình nhiều thành viên và nhóm bạn cùng lịch trình. Chọn tự lái để linh hoạt điểm dừng, hoặc thuê kèm tài xế để cả nhóm có thêm thời gian trò chuyện và nghỉ ngơi.', comfort],
  ['toyota-innova-cross', 'Toyota Innova Cross', 'Toyota', 'MPV', 8, 1100000, 'Xăng',
    'Toyota Innova Cross là gợi ý cho những chuyến đi gia đình đông người hoặc đưa đón theo nhóm. Cấu hình mẫu dùng 8 chỗ; khi đặt xe, hãy xác nhận số người cùng lượng hành lý để chọn đúng chiếc xe phù hợp.', comfort],
  ['kia-carnival', 'Kia Carnival', 'Kia', 'MPV', 7, 1600000, 'Dầu diesel',
    'Kia Carnival phù hợp cho lịch trình đưa đón gia đình, nhóm khách hoặc những chuyến nghỉ dưỡng. Mẫu danh mục dùng cấu hình 7 chỗ, dành cho các hành trình cần sắp xếp cả người đi và hành lý một cách thoải mái.', comfort],
  ['ford-mustang', 'Ford Mustang', 'Ford', 'Thể thao', 4, 3000000, 'Xăng',
    'Ford Mustang dành cho những dịp muốn tạo dấu ấn riêng, từ kỳ nghỉ đến sự kiện đặc biệt. Mẫu danh mục dùng cấu hình 4 chỗ; nên xác nhận không gian hàng ghế sau và hành lý theo nhu cầu trước khi thuê.', comfort],
];

export const catalogCars20 = rows.map(([slug, name, brand, type, seats, price, fuel, description, amenities], index) => ({
  _id: `catalog-${slug}`, name, brand, type, seats, price, fuel, description, amenities: [...amenities],
  gear: 'Tự động', location: 'Quy Nhơn', plate: `MAU-${String(index + 1).padStart(3, '0')}`,
  image: CAR_PLACEHOLDER, gallery: [], modes: ['self', 'driver'], active: true, isSample: true,
})).map(withCarIllustration);
