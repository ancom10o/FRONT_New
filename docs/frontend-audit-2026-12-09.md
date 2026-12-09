# Báo cáo rà soát Frontend ngày 09/12/2026

## Phạm vi và cách kiểm chứng

Rà soát mã nguồn trong src, điều hướng tại App và navigation, component dùng chung, form, modal, hook tải dữ liệu và các service API. Đối chiếu các nhóm endpoint với controller trong dự án backend. Chỉ sửa frontend và script kiểm tra.

Người dùng yêu cầu dừng điều khiển máy trong quá trình thực hiện. Đã dừng thao tác trình duyệt và server kiểm tra tạm thời. Những kết luận về giao diện bên dưới dựa trên mã nguồn, TypeScript, lint và kiểm tra tự động. Chưa xác nhận trực quan ở 100%, 125%, 150%, trên thiết bị nhỏ hoặc với trình đọc màn hình.

## Danh sách màn hình và chức năng đã rà source

| Nhóm | Thành phần | Nội dung rà soát |
| --- | --- | --- |
| Phiên đăng nhập | LoginView, App, auth store, auth API | Đăng nhập, khôi phục phiên, phiên hết hạn, lỗi kết nối, bỏ tài khoản demo |
| Khung ứng dụng | Header, Sidebar, PageHeader, FilterBar, navigation | Điều hướng theo vai trò, tìm kiếm, thông báo, nhãn vai trò, focus, bố cục viewport |
| Tổng quan dự án | PMOverview, EmployeeOverview | Tính tổng từ API, công việc quá hạn, ngày địa phương, trạng thái tải/rỗng/lỗi |
| Danh sách dự án | ProjectList, EmployeeProjects | Tìm kiếm, trạng thái, quyền, dữ liệu API, mở dự án, bảng cuộn |
| Chi tiết dự án | ProjectWorkspace, ProjectOverview | Thao tác vòng đời, nhóm thành viên, nhật ký, tạo task trong dự án |
| Kanban | ProjectKanban | Cột trạng thái, bộ lọc, thẻ, hạn hoàn thành, cuộn nội bộ |
| Tiến độ | ProjectGantt, ProjectTimelineView, TimelineChart, WorkSphereGantt, ganttGeometry | Phạm vi dự án, bộ lọc tuần/tháng, quyền đổi lịch, định dạng ngày |
| Lịch | CalendarView | Phạm vi quản lý/nhân viên, chọn tháng/ngày, trạng thái tải/lỗi |
| Công việc | TaskList, TaskWorkflowPanel, TaskDetailDrawer | Danh sách, chi tiết, thao tác trạng thái, bình luận, người theo dõi, tệp |
| Form công việc | TaskFormModal, ReassignTaskModal, RescheduleTaskModal, schema | Giá trị mặc định, dự án cố định, validation, ngày không tồn tại, lỗi lưu |
| Form dự án | ProjectFormModal, project schema | Chủ trì, ngày, lưu/hủy, thay đổi chưa lưu, hiển thị lỗi |
| Thành viên dự án | ProjectMembersModal | Tìm theo hồ sơ/phòng ban, chọn nhiều, vai trò, lỗi lưu từng phần, khóa thao tác |
| Nhân sự | MembersWorkload, ManagerTeam | Danh sách, hồ sơ, hiệu suất, tài khoản, phân quyền, nhãn trường |
| Hồ sơ cá nhân | EmployeeProfileModal, profileFields, cv-extractor | Trường nhập có nhãn, ngày, tài liệu, đổi mật khẩu, thông tin kỹ thuật |
| Phê duyệt | ProfileApprovalBoard | Nội dung thay đổi có nhãn, thông tin rỗng, phê duyệt/từ chối, modal |
| Phòng ban | DepartmentManagement | Danh sách, chi tiết, form, vai trò, loại ID nội bộ |
| Vai trò | PermissionManagement | Quyền truy cập, xác nhận đổi quyền, khóa khi lưu, tải/rỗng/lỗi |
| Cảnh báo | AlertsView | Bộ lọc hạn, chỉnh sửa, trạng thái, dữ liệu API |
| Tin nhắn | ComingSoonMessages, MessengerView, chat API | Hội thoại thật, bỏ tin nhắn lưu cục bộ, mention, tải lịch sử, phạm vi người dùng |
| Tổng quan nhân sự | HROverview | Thuật ngữ, dữ liệu thống kê, tương thích endpoint, vai trò |
| Báo cáo nhân sự | HRScorecard, HRComparison, HRTaskList, useHR | Điểm từ API, lỗi/rỗng, xếp thứ tự biểu đồ, nhãn vai trò |
| Email | EmailConfigView, useEmailConfig, email API | Dữ liệu đọc/lưu thật, thông báo lỗi, ngăn báo lưu giả |
| Chức năng chưa hỗ trợ | HRModulePlaceholder, EmployeeAttendance | Trạng thái chưa khả dụng, không tự tạo dữ liệu |
| Dùng chung | StatusBadge, PriorityBadge, displayLabel, RenderErrorBoundary, useDialog | Nhãn, giá trị lạ, ngày/số không hợp lệ, lỗi render, bàn phím modal |
| Tích hợp | Toàn bộ file src/services/api | Endpoint, xác thực, thông báo lỗi, adapter, nguồn dữ liệu và bộ chuyển đổi |

Một số component cũ như HRScorecard, HRComparison, HRTaskList, EmailConfigView và ManagerTeam hiện không có đường vào trực tiếp từ App. Chúng vẫn được kiểm tra source và sửa trạng thái lỗi. Chưa xác nhận vận hành qua giao diện thực tế.

## Vấn đề phát hiện và thay đổi đã thực hiện

| Mức độ | Vấn đề | Cách xử lý |
| --- | --- | --- |
| Critical | Mock adapter có thể được bật lại qua biến môi trường và được import vào ứng dụng | Gỡ import và adapter khỏi API client. Ứng dụng luôn dùng HTTP transport thật |
| High | Email lưu local trước khi gọi API, thất bại vẫn trả kết quả thành công | Bỏ lưu cấu hình trong localStorage và bỏ catch trả cấu hình giả |
| High | Điểm nhân sự có thể được tự tổng hợp và gán hạng khi endpoint lỗi hoặc trả rỗng | Chỉ đọc /hr/scorecards. Lỗi truyền về UI, mảng rỗng giữ nguyên |
| High | Màn hình tin nhắn cũ lưu hội thoại trên trình duyệt | Chuyển entry point MessengerView sang màn hình chat gọi API thật |
| High | API client đã chuẩn hóa lỗi nhưng tổng quan nhân sự lại dò chuỗi 404 trong message | ApiError giữ status cho logic nội bộ. Chỉ fallback tới API thật khi endpoint trả 404 |
| High | Vai trò được chọn trong popup thành viên nhưng luôn gửi MEMBER | Gửi vai trò đã chọn cho người có vai trò quản lý, thành viên còn lại dùng MEMBER |
| High | Form đổi người phụ trách đóng trước khi request hoàn tất và bỏ lý do nhập | Chờ API thành công mới đóng, gửi lý do thật, giữ dữ liệu và hiển thị lỗi khi thất bại |
| High | Mã CSS ẩn bộ chọn nhân sự và vai trò | Gỡ CSS ẩn. Hiển thị điều khiển thực, có nhãn và responsive |
| High | Thao tác công việc có thể được gửi lặp | Thêm khóa đồng bộ cho thao tác đang chạy và disabled vùng thao tác |
| Medium | Hủy xóa tệp vẫn có thể chạy luồng thông báo thành công | Xác nhận trước khi vào luồng xử lý thành công |
| Medium | Khi không tải được công việc chi tiết, có thể chỉ hiện Đang tải | Có lỗi thân thiện và nút thử lại nếu không có dữ liệu |
| Medium | Request cũ trong chi tiết task có thể ghi đè request mới | Đánh số lần tải và bỏ phản hồi hết hiệu lực |
| Medium | Tìm kiếm đầu trang đợi tải đồng loạt mọi hồ sơ | Hiển thị dữ liệu cơ bản trước, tải hồ sơ khi bắt đầu tìm, tối đa 4 yêu cầu mỗi nhóm |
| Medium | Vai trò, ID nội bộ và nhãn tiếng Anh xuất hiện trong hồ sơ/phòng ban/báo cáo | Dùng nhãn tiếng Việt, bỏ ID không có giá trị nghiệp vụ và thông tin trùng |
| Medium | Giá trị nhật ký không nhận diện có thể lộ enum hoặc nội dung máy chủ | Dùng mô tả nghiệp vụ trung tính cho hành động chưa được ánh xạ |
| Medium | Ngày mặc định/quá hạn dùng ngày UTC | Dùng ngày địa phương cho các màn hình đã sửa |
| Medium | Form task chỉ kiểm tra mẫu ngày, có thể chấp nhận 30/02 | Kiểm tra ngày thực sự tồn tại trong lịch |
| Medium | Badge không nhận diện enum lại hiển thị Thấp hoặc Chưa bắt đầu | Hiển thị Chưa xác định |
| Medium | NaN hoặc phần trăm ngoài khoảng có thể truyền vào giao diện | Chuẩn hóa số hữu hạn và giới hạn phần trăm trong bộ chuyển đổi task/project |
| Medium | Modal thiếu giữ focus, đóng Escape và phục hồi focus | Tạo useDialog dùng chung, áp dụng form task/dự án, thành viên, hồ sơ, phê duyệt, đổi người phụ trách, đổi lịch, phòng ban, form tài khoản và drawer |
| Medium | Đóng form task/dự án dễ mất thay đổi | Hỏi xác nhận khi có thay đổi chưa lưu, chặn đóng trong lúc submit |
| Medium | Phân quyền chưa phân biệt đang tải và không có kết quả | Bổ sung loading, khóa thao tác khi cập nhật và xác nhận đổi vai trò |
| Medium | Email và component báo cáo cũ không hiển thị lỗi hook | Hiển thị lỗi và nút thử lại, trạng thái rỗng rõ ràng |
| Medium | Lỗi render có thể khiến màn hình trắng | Thêm RenderErrorBoundary bao từng màn hình |
| Low | Thông báo được đánh dấu đã đọc ngay cả khi API thất bại | Chỉ cập nhật đã đọc khi API thành công |
| Low | Biểu đồ nhân sự lấy 10 phần tử nhưng nhãn ghi Top 15 | Sắp xếp theo điểm và dùng nhãn 10 nhân sự |
| Low | Component Gantt cũ dùng thiết kế và bộ lọc khác | Chuyển thành wrapper dùng TimelineChart và giới hạn ID dự án |

## Nguồn dữ liệu thật

- src không còn mock adapter, tài khoản demo, token mock, dữ liệu sinh bằng Math.random hoặc hội thoại lưu cục bộ.
- API_BASE_URL tiếp tục sử dụng VITE_API_BASE_URL hiện có. Nếu không cấu hình, frontend dùng /api qua proxy tới 127.0.0.1:8080.
- Controller backend hiện hỗ trợ cả đường dẫn /api/... và /... cho các nhóm chức năng đã đối chiếu.
- localStorage trong ứng dụng chỉ còn phục vụ accessToken.
- Fixture của bộ test cũ được chuyển từ src/mocks sang scripts/fixtures. Fixture chỉ dùng khi chạy script test và không được ứng dụng import.
- Không xóa dữ liệu trong database hoặc dữ liệu lưu ở trình duyệt của người dùng.
- Chấm công, lương và đơn nghỉ phép tiếp tục hiển thị chưa khả dụng khi hệ thống chưa cung cấp nguồn dữ liệu tương ứng.
- Phần trích xuất văn bản từ CV chạy trên thiết bị để đọc tài liệu, sau đó gọi /ai/cv-extract. Đây là xử lý tài liệu thật.

## Kiểm tra

- TypeScript đã đạt sau các thay đổi.
- ESLint đã đạt.
- Build production đã đạt. Vite còn cảnh báo bundle JavaScript lớn hơn 500 kB.
- test:real-api gồm 10 ca hồi quy đã đạt. Các ca này mô phỏng HTTP lỗi tại ranh giới transport để kiểm tra phản ứng của service, không thêm dữ liệu mẫu vào ứng dụng.
- test:p0 đã đạt.
- test:project-form đã đạt.
- test:gantt đã đạt.
- test:gantt-geometry đã đạt.
- Bốn bộ test cũ dùng fixture và chỉ chứng minh các điều kiện chúng kiểm tra. Chúng không chứng minh CRUD với backend thật.
- Đã gọi GET /api/auth/me tại backend local và GET /auth/me tại địa chỉ backend cấu hình, đều nhận HTTP 500 trong trạng thái chưa xác thực.

10 ca hồi quy mới kiểm tra không còn import mock kể cả khi biến môi trường cũ bật, lỗi đọc email, lỗi lưu email, lỗi điểm nhân sự, scorecards rỗng, giới hạn fallback tổng quan nhân sự, lỗi mạng, hết phiên, ngày không tồn tại và định dạng ngày lỗi.

## Vấn đề còn lại và giới hạn

1. Backend trả 500 khi kiểm tra phiên chưa xác thực. Cần kiểm tra luồng xử lý lỗi xác thực/security của backend để trả đúng phản hồi xác thực. Không sửa contract hoặc backend trong lượt này.
2. Chưa có kiểm chứng CRUD có xác thực, upload/download, đổi mật khẩu, gợi ý AI, gửi tin nhắn hoặc phê duyệt với tài khoản thật. Các thao tác đó chưa được thực hiện qua API trong lượt audit này.
3. Chưa đo trực quan chiều cao, cuộn, vị trí dropdown, tab order, độ tương phản, thiết bị nhỏ hoặc các mức zoom. Người dùng yêu cầu không điều khiển máy.
4. Các popup đã tích hợp useDialog vẫn cần kiểm tra bàn phím, focus khi lồng nhau và trình đọc màn hình thực tế. Chưa tuyên bố toàn hệ thống đạt chuẩn accessibility.
5. Bundle chính còn lớn. Cần đo thời gian tải trên thiết bị/mạng mục tiêu trước khi chọn cách chia bundle, đặc biệt phần biểu đồ và đọc CV.
6. Backend thiếu hoặc lỗi endpoint tùy chọn sẽ hiển thị lỗi thật. Không có dữ liệu mẫu hoặc điểm tự tính để che việc này.

Báo cáo này ghi nhận việc rà source và kết quả kiểm tra thực sự đã thực hiện. Chưa đủ bằng chứng để tuyên bố sản phẩm đã sẵn sàng vận hành thương mại trên mọi thiết bị.

## File và component thay đổi

- package.json
- scripts/verify-gantt-mock.mjs
- scripts/verify-p0-mock.mjs
- scripts/verify-project-form.mjs
- src/App.tsx
- src/components/common/PriorityBadge.tsx
- src/components/common/StatusBadge.tsx
- src/components/common/displayLabel.ts
- src/components/common/profileFields.ts
- src/components/layout/Header.tsx
- src/config/navigation.ts
- src/features/auth/LoginView.tsx
- src/features/core/CoreWorkflowView.tsx
- src/features/dashboard/PMOverview.tsx
- src/features/departments/DepartmentManagement.tsx
- src/features/email-config/EmailConfigView.tsx
- src/features/hr/HRComparison.tsx
- src/features/hr/HROverview.tsx
- src/features/hr/HRScorecard.tsx
- src/features/hr/HRTaskList.tsx
- src/features/members/EmployeeProfileModal.tsx
- src/features/members/ManagerTeam.tsx
- src/features/members/MembersWorkload.tsx
- src/features/members/ProfileApprovalBoard.tsx
- src/features/messages/MessengerView.tsx
- src/features/permissions/PermissionManagement.tsx
- src/features/projects/ProjectFormModal.tsx
- src/features/projects/ProjectGantt.tsx
- src/features/projects/ProjectKanban.tsx
- src/features/projects/ProjectMembersModal.tsx
- src/features/projects/ProjectOverview.tsx
- src/features/tasks/ReassignTaskModal.tsx
- src/features/tasks/TaskDetailDrawer.tsx
- src/features/tasks/TaskFormModal.tsx
- src/features/tasks/TaskList.tsx
- src/features/tasks/TaskWorkflowPanel.tsx
- src/features/timeline/RescheduleTaskModal.tsx
- src/features/timeline/TimelineChart.tsx
- src/index.css
- src/mocks/mockApi.ts
- src/schema/project.schema.ts
- src/schema/task.schema.ts
- src/services/api/client.ts
- src/services/api/dashboard.api.ts
- src/services/api/email.api.ts
- src/services/api/hr.api.ts
- src/services/api/project.api.ts
- src/services/api/task.api.ts
- src/hooks/useDialog.ts
- src/components/common/RenderErrorBoundary.tsx
- scripts/verify-real-api.mjs
- scripts/fixtures/mockApi.ts (fixture của test cũ chuyển khỏi src)
