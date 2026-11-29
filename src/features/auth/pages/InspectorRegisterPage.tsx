import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  CircularProgress,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  InputAdornment,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Visibility,
  VisibilityOff,
  ArrowBackRounded,
  ArrowForwardRounded,
  CheckCircleRounded,
  VerifiedUserOutlined,
  DeleteOutlined,
  InsertDriveFileOutlined,
  EmailOutlined,
  HelpOutlineRounded,
  CloseRounded,
  DocumentScannerOutlined,
  BadgeOutlined,
} from '@mui/icons-material';
import { Link as RouterLink, Navigate } from 'react-router-dom';
import { AuthPageLayout } from '../components/AuthPageLayout';
import { AuthLoadingScreen } from '../components/AuthSessionBootstrapper';
import {
  getAuthErrorMessage,
  sendRegistrationOtp,
} from '../api/authApi';
import { inspectorApplicationApi } from '../api/inspectorApplicationApi';
import { extractCccdImageText, parseCccdOcrText } from '../utils/cccdOcr';
import { getAuthRedirectTarget } from '../utils/authRedirect';
import { useAuthStore } from '../store/authStore';
import { useQuery } from '@tanstack/react-query';
import { pilotLicenseClassApi } from '../api/pilotLicenseClassApi';

const authInputSx = {
  '& .MuiOutlinedInput-root': {
    bgcolor: '#F8FBFA',
    borderRadius: '8px',
    color: '#173B36',
    fontSize: '14px',
    '& fieldset': {
      borderColor: '#D6E4E0',
      transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
    },
    '&:hover fieldset': {
      borderColor: '#96BDB5',
    },
    '&.Mui-focused fieldset': {
      borderColor: '#087E8B',
      borderWidth: '1.5px',
      boxShadow: '0 0 0 3px rgba(8, 126, 139, 0.13)',
    },
  },
  '& .MuiInputLabel-root': {
    color: '#5F7872',
    fontSize: '14px',
    '&.Mui-focused': {
      color: '#087E8B',
    },
  },
  '& .MuiInputBase-input': {
    py: '12px',
    fontSize: '14px',
    '&::placeholder': {
      color: '#607972',
      opacity: 1,
    },
  },
};

export default function InspectorRegisterPage() {
  const status = useAuthStore((state) => state.status);
  const roles = useAuthStore((state) => state.roles);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const licenseClassesQuery = useQuery({
    queryKey: ['pilot-license-classes', 'active'],
    queryFn: pilotLicenseClassApi.listActive,
    staleTime: 60_000,
  });

  const [activeStep, setActiveStep] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  // Step 0: Account & Credentials
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Step 1: Identity, UAV License & Document Scan
  const [citizenId, setCitizenId] = useState('');
  const [address, setAddress] = useState('');
  const [cccdFrontPreview, setCccdFrontPreview] = useState<string | null>(null);
  const [cccdBackPreview, setCccdBackPreview] = useState<string | null>(null);
  const [cccdFrontFileKey, setCccdFrontFileKey] = useState<string | null>(null);
  const [cccdBackFileKey, setCccdBackFileKey] = useState<string | null>(null);
  const [cccdFrontText, setCccdFrontText] = useState('');
  const [cccdBackText, setCccdBackText] = useState('');
  const [scanningCccd, setScanningCccd] = useState<'front' | 'back' | null>(null);
  const [cccdScanNotice, setCccdScanNotice] = useState<{
    severity: 'success' | 'info';
    text: string;
  } | null>(null);
  const [pilotLicenseNumber, setPilotLicenseNumber] = useState('');
  const [pilotLicenseClass, setPilotLicenseClass] = useState('');
  const [pilotLicenseExpiresAt, setPilotLicenseExpiresAt] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [licenseScanFileKey, setLicenseScanFileKey] = useState<string | null>(null);
  const [uploadingScan, setUploadingScan] = useState(false);
  const [helpGuideOpen, setHelpGuideOpen] = useState(false);

  // Step 2: OTP Verification & Submission
  const [otpCode, setOtpCode] = useState('');
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [submittingApplication, setSubmittingApplication] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => setCountdown((c) => c - 1), 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  useEffect(() => {
    return () => {
      if (cccdFrontPreview) URL.revokeObjectURL(cccdFrontPreview);
    };
  }, [cccdFrontPreview]);

  useEffect(() => {
    return () => {
      if (cccdBackPreview) URL.revokeObjectURL(cccdBackPreview);
    };
  }, [cccdBackPreview]);

  if (status === 'checking') {
    return <AuthLoadingScreen />;
  }

  if (status === 'authenticated') {
    const destination = getAuthRedirectTarget(null, roles);
    return <Navigate to={destination} replace />;
  }

  const validateStep0 = (): boolean => {
    setErrorMessage(null);
    if (!fullName.trim()) {
      setErrorMessage('Vui lòng nhập họ và tên đầy đủ của bạn.');
      return false;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setErrorMessage('Vui lòng nhập địa chỉ email hợp lệ.');
      return false;
    }
    if (password.length < 8) {
      setErrorMessage('Mật khẩu phải có ít nhất 8 ký tự.');
      return false;
    }
    if (
      !/[A-Z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[^A-Za-z0-9]/.test(password)
    ) {
      setErrorMessage(
        'Mật khẩu cần có ít nhất 1 chữ hoa, 1 chữ số và 1 ký tự đặc biệt.',
      );
      return false;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Mật khẩu xác nhận không khớp.');
      return false;
    }
    return true;
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Check size limit: 50MB
    if (file.size > 50 * 1024 * 1024) {
      setErrorMessage('Kích thước tệp không được vượt quá 50MB.');
      return;
    }

    setSelectedFile(file);
    setErrorMessage(null);
    setUploadingScan(true);

    try {
      const fileKey = await inspectorApplicationApi.uploadLicenseScan(file);
      setLicenseScanFileKey(fileKey);
    } catch (err) {
      setSelectedFile(null);
      setLicenseScanFileKey(null);
      setErrorMessage(getAuthErrorMessage(err));
    } finally {
      setUploadingScan(false);
    }
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setLicenseScanFileKey(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleCccdScan = async (
    side: 'front' | 'back',
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMessage('Vui lòng chọn tệp hình ảnh (JPG, PNG, WEBP) để chụp / tải CCCD.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage('Kích thước ảnh CCCD không được vượt quá 10MB.');
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    if (side === 'front') {
      setCccdFrontFileKey(null);
      setCccdFrontPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return previewUrl;
      });
    } else {
      setCccdBackFileKey(null);
      setCccdBackPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return previewUrl;
      });
    }

    setErrorMessage(null);
    setCccdScanNotice(null);
    setScanningCccd(side);

    try {
      const [fileKey, extractedText] = await Promise.all([
        inspectorApplicationApi.uploadCitizenIdScan(file),
        extractCccdImageText(file).catch(() => ''),
      ]);

      if (side === 'front') {
        setCccdFrontFileKey(fileKey);
        setCccdFrontText(extractedText);
      } else {
        setCccdBackFileKey(fileKey);
        setCccdBackText(extractedText);
      }

      const nextFrontText = side === 'front' ? extractedText : cccdFrontText;
      const nextBackText = side === 'back' ? extractedText : cccdBackText;

      const parsed = parseCccdOcrText({
        frontText: nextFrontText,
        backText: nextBackText,
      });

      const filledLabels: string[] = [];
      if (parsed.citizenId) {
        setCitizenId(parsed.citizenId);
        filledLabels.push('Số CCCD');
      }
      if (parsed.address) {
        setAddress(parsed.address);
        filledLabels.push('Địa chỉ thường trú');
      }
      if (!fullName.trim() && parsed.fullName) {
        setFullName(parsed.fullName);
        filledLabels.push('Họ tên');
      }

      if (filledLabels.length > 0) {
        setCccdScanNotice({
          severity: 'success',
          text: `Đã lưu ảnh CCCD lên hệ thống và tự động điền: ${filledLabels.join(', ')}. Vui lòng kiểm tra lại thông tin trước khi tiếp tục.`,
        });
      } else {
        setCccdScanNotice({
          severity: 'info',
          text: `Đã lưu ảnh CCCD ${side === 'front' ? 'mặt trước' : 'mặt sau'} lên hệ thống. Chưa nhận diện được chữ rõ nét — bạn có thể nhập hoặc chỉnh sửa thủ công bên dưới.`,
        });
      }
    } catch (err) {
      if (side === 'front') {
        setCccdFrontFileKey(null);
        setCccdFrontPreview((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
      } else {
        setCccdBackFileKey(null);
        setCccdBackPreview((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
      }
      setErrorMessage(getAuthErrorMessage(err));
    } finally {
      setScanningCccd(null);
    }
  };

  const handleRemoveCccdSide = (side: 'front' | 'back') => {
    if (side === 'front') {
      setCccdFrontFileKey(null);
      setCccdFrontPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setCccdFrontText('');
    } else {
      setCccdBackFileKey(null);
      setCccdBackPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setCccdBackText('');
    }
    setCccdScanNotice(null);
  };

  const validateStep1 = (): boolean => {
    setErrorMessage(null);
    if (!cccdFrontFileKey) {
      setErrorMessage('Vui lòng chụp hoặc tải lên ảnh CCCD mặt trước.');
      return false;
    }
    if (!cccdBackFileKey) {
      setErrorMessage('Vui lòng chụp hoặc tải lên ảnh CCCD mặt sau.');
      return false;
    }
    if (!citizenId.trim() || citizenId.trim().length < 9) {
      setErrorMessage('Vui lòng nhập số CCCD / Hộ chiếu hợp lệ (tối thiểu 9 ký tự).');
      return false;
    }
    if (!pilotLicenseNumber.trim()) {
      setErrorMessage('Vui lòng nhập Số hiệu Bằng lái / Chứng chỉ điều khiển UAV.');
      return false;
    }
    if (!pilotLicenseClass) {
      setErrorMessage('Vui lòng chọn hạng bằng lái UAV.');
      return false;
    }
    if (!licenseScanFileKey) {
      setErrorMessage('Vui lòng tải lên tài liệu / ảnh chụp bằng chứng bằng lái UAV.');
      return false;
    }
    return true;
  };

  const handleProceedToOtp = async () => {
    if (!validateStep1()) return;

    setSendingOtp(true);
    setErrorMessage(null);
    try {
      const otpRes = await sendRegistrationOtp({
        email: email.trim(),
        phoneNumber: phoneNumber.trim() || undefined,
        channel: 'EMAIL',
      });
      setChallengeToken(otpRes.challengeToken);
      setOtpCode('');
      setCountdown(60);
      setActiveStep(2);
    } catch (err) {
      setErrorMessage(getAuthErrorMessage(err));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    setSendingOtp(true);
    setErrorMessage(null);
    try {
      const otpRes = await sendRegistrationOtp({
        email: email.trim(),
        phoneNumber: phoneNumber.trim() || undefined,
        channel: 'EMAIL',
      });
      setChallengeToken(otpRes.challengeToken);
      setCountdown(60);
    } catch (err) {
      setErrorMessage(getAuthErrorMessage(err));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmitApplication = async () => {
    if (
      !challengeToken ||
      otpCode.length !== 6 ||
      !licenseScanFileKey ||
      !cccdFrontFileKey ||
      !cccdBackFileKey
    )
      return;
    setSubmittingApplication(true);
    setErrorMessage(null);
    try {
      await inspectorApplicationApi.submit({
        email: email.trim(),
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim() || undefined,
        password,
        citizenId: citizenId.trim(),
        address: address.trim() || 'Chưa cung cấp',
        pilotLicenseNumber: pilotLicenseNumber.trim(),
        pilotLicenseClass: pilotLicenseClass.trim(),
        pilotLicenseExpiresAt: pilotLicenseExpiresAt
          ? new Date(pilotLicenseExpiresAt).toISOString()
          : undefined,
        licenseScanFileKey,
        citizenIdFrontFileKey: cccdFrontFileKey,
        citizenIdBackFileKey: cccdBackFileKey,
        otpChallengeToken: challengeToken,
        otpCode: otpCode.trim(),
      });
      setSubmittedSuccess(true);
    } catch (err) {
      setErrorMessage(getAuthErrorMessage(err));
    } finally {
      setSubmittingApplication(false);
    }
  };

  if (submittedSuccess) {
    return (
      <AuthPageLayout
        title="Nộp Hồ sơ Thành công"
        subtitleText="SmartDroneInspection Partner Network"
        backLabel="Quay lại trang chủ"
        backTo="/inspector"
        heroTagline={{
          line1: 'Partner UAV Network,',
          line2: 'Verified & Certified',
        }}
      >
        <Stack spacing={3} sx={{ textAlign: 'center', py: 2 }}>
          <Box sx={{ display: 'flex', justifyContent: 'center' }}>
            <Box
              sx={{
                width: 72,
                height: 72,
                borderRadius: '50%',
                bgcolor: '#E6F4F1',
                display: 'grid',
                placeItems: 'center',
                color: '#087E8B',
              }}
            >
              <CheckCircleRounded sx={{ fontSize: 44 }} />
            </Box>
          </Box>

          <Stack spacing={1}>
            <Typography variant="h6" sx={{ fontWeight: 700, color: '#173B36' }}>
              Hồ sơ của bạn đã được gửi tới Manager xét duyệt!
            </Typography>
            <Typography variant="body2" sx={{ color: '#4B6B64', lineHeight: 1.6 }}>
              Chúng tôi đã gửi email xác nhận đã nhận hồ sơ tới <strong>{email}</strong>.
              Người quản lý (Manager) sẽ xem xét thông tin bằng lái và chứng chỉ của bạn.
            </Typography>
          </Stack>

          <Paper
            variant="outlined"
            sx={{
              p: 2,
              borderRadius: '10px',
              bgcolor: '#F8FBFA',
              borderColor: '#D6E4E0',
              textAlign: 'left',
            }}
          >
            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#173B36', mb: 1 }}>
              Quy trình tiếp theo:
            </Typography>
            <Typography variant="body2" sx={{ color: '#4B6B64', fontSize: '13px', mb: 0.75 }}>
              1. <strong>Xét duyệt hồ sơ:</strong> Manager xem xét thông tin và bằng chứng bằng lái bạn đã nộp.
            </Typography>
            <Typography variant="body2" sx={{ color: '#4B6B64', fontSize: '13px', mb: 0.75 }}>
              2. <strong>Thông báo qua Email:</strong> Kết quả (Đồng ý hoặc Từ chối kèm lý do) sẽ được gửi qua email.
            </Typography>
            <Typography variant="body2" sx={{ color: '#4B6B64', fontSize: '13px' }}>
              3. <strong>Ký hợp đồng trực tiếp:</strong> Sau khi được chấp thuận, bạn và Manager sẽ gặp mặt trực tiếp để ký hợp đồng hợp tác và kích hoạt tài khoản.
            </Typography>
          </Paper>

          <Stack direction="row" spacing={1.5} sx={{ justifyContent: 'center' }}>
            <Button
              component={RouterLink}
              to="/"
              variant="outlined"
              sx={{
                minHeight: 42,
                borderRadius: '8px',
                borderColor: '#96BDB5',
                color: '#173B36',
                textTransform: 'none',
                fontWeight: 600,
              }}
            >
              Về trang chủ
            </Button>
            <Button
              component={RouterLink}
              to="/inspector/login"
              variant="contained"
              sx={{
                minHeight: 42,
                borderRadius: '8px',
                bgcolor: '#087E8B',
                textTransform: 'none',
                fontWeight: 600,
                '&:hover': { bgcolor: '#066B70' },
              }}
            >
              Đến trang Đăng nhập
            </Button>
          </Stack>
        </Stack>
      </AuthPageLayout>
    );
  }

  return (
    <AuthPageLayout
      eyebrow="Đối tác Phi công · Inspector Portal"
      title="Đăng ký Đối tác Phi công"
      description="Tạo tài khoản và nộp hồ sơ năng lực để tham gia mạng lưới kiểm định UAV."
      subtitleText="Đã có tài khoản đối tác?"
      subtitleLinkText="Đăng nhập Inspector"
      subtitleLinkTo="/inspector/login"
      backLabel="Quay lại trang chủ"
      backTo="/inspector"
      formMaxWidth="430px"
      heroTagline={{
        line1: 'Partner UAV Network,',
        line2: 'Verified & Certified',
      }}
    >
      <Stack spacing={2.25}>
        {/* ===================== STEP 0: THÔNG TIN TÀI KHOẢN ===================== */}
        {activeStep === 0 && (
          <Stack spacing={1.75}>
            <TextField
              label="Họ và tên đầy đủ *"
              placeholder="Nguyễn Văn Bay"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              fullWidth
              sx={authInputSx}
            />

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
              <TextField
                label="Email đăng ký *"
                placeholder="pilot@gmail.com"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                fullWidth
                sx={authInputSx}
              />
              <TextField
                label="Số điện thoại"
                placeholder="0912345678"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                fullWidth
                sx={authInputSx}
              />
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
              <TextField
                label="Mật khẩu *"
                placeholder="••••••••••••"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                fullWidth
                sx={authInputSx}
                slotProps={{
                  input: {
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          edge="end"
                          sx={{ color: '#758984' }}
                        >
                          {showPassword ? <VisibilityOff /> : <Visibility />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  },
                }}
              />
              <TextField
                label="Xác nhận mật khẩu *"
                placeholder="••••••••••••"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                fullWidth
                sx={authInputSx}
              />
            </Box>

            {errorMessage && (
              <Alert severity="error" sx={{ borderRadius: 2, py: 0.5 }}>
                {errorMessage}
              </Alert>
            )}

            <Button
              type="button"
              variant="contained"
              size="large"
              endIcon={<ArrowForwardRounded />}
              onClick={() => {
                if (validateStep0()) setActiveStep(1);
              }}
              sx={{
                minHeight: 46,
                borderRadius: '8px',
                bgcolor: '#087E8B',
                fontSize: '14.5px',
                fontWeight: 600,
                textTransform: 'none',
                '&:hover': { bgcolor: '#066B70' },
              }}
            >
              Tiếp tục
            </Button>
          </Stack>
        )}

        {/* ===================== STEP 1: CCCD, BẰNG LÁI & TẢI ẢNH BẰNG CHỨNG ===================== */}
        {activeStep === 1 && (
          <Stack spacing={1.75}>
            {/* SCAN ẢNH CCCD MẶT TRƯỚC & MẶT SAU ĐỂ TỰ ĐỘNG ĐIỀN */}
            <Paper
              variant="outlined"
              sx={{
                p: 1.5,
                borderRadius: '10px',
                bgcolor: '#F8FBFA',
                borderColor: '#D6E4E0',
              }}
            >
              <Stack spacing={1.25}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                    <DocumentScannerOutlined sx={{ color: '#087E8B', fontSize: 19 }} />
                    <Typography sx={{ fontWeight: 700, fontSize: '13.5px', color: '#173B36' }}>
                      Ảnh CCCD mặt trước &amp; mặt sau *
                    </Typography>
                  </Stack>
                  {scanningCccd && (
                    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                      <CircularProgress size={14} sx={{ color: '#087E8B' }} />
                      <Typography sx={{ fontSize: '11.5px', color: '#087E8B', fontWeight: 600 }}>
                        {scanningCccd === 'front' ? 'Đang tải & quét mặt trước…' : 'Đang tải & quét mặt sau…'}
                      </Typography>
                    </Stack>
                  )}
                </Stack>

                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1fr) minmax(0, 1fr)' },
                    gap: 1.25,
                  }}
                >
                  {(
                    [
                      {
                        side: 'front' as const,
                        label: 'CCCD mặt trước',
                        shortLabel: 'Mặt trước',
                        inputId: 'cccd-front-scan-input',
                        preview: cccdFrontPreview,
                        fileKey: cccdFrontFileKey,
                      },
                      {
                        side: 'back' as const,
                        label: 'CCCD mặt sau',
                        shortLabel: 'Mặt sau',
                        inputId: 'cccd-back-scan-input',
                        preview: cccdBackPreview,
                        fileKey: cccdBackFileKey,
                      },
                    ] as const
                  ).map(({ side, label, shortLabel, inputId, preview, fileKey }) => (
                    <Box
                      key={side}
                      sx={{
                        minWidth: 0,
                        overflow: 'hidden',
                        border: '1px dashed',
                        borderColor: fileKey ? '#087E8B' : '#CBD5E1',
                        borderRadius: '8px',
                        bgcolor: '#FFFFFF',
                        p: 1,
                      }}
                    >
                      {preview ? (
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', minWidth: 0 }}>
                          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
                            <Box
                              component="img"
                              src={preview}
                              alt={label}
                              sx={{
                                width: 48,
                                height: 32,
                                objectFit: 'cover',
                                borderRadius: '4px',
                                border: '1px solid #E2E8F0',
                                flexShrink: 0,
                              }}
                            />
                            <Box sx={{ minWidth: 0 }}>
                              <Typography sx={{ fontSize: '12.5px', fontWeight: 700, color: '#0F766E', lineHeight: 1.25 }}>
                                {shortLabel}
                              </Typography>
                              <Typography sx={{ fontSize: '11px', color: fileKey ? '#15803D' : '#64748B', lineHeight: 1.2 }}>
                                {fileKey ? 'Đã lưu hệ thống' : 'Đang tải lên…'}
                              </Typography>
                            </Box>
                          </Stack>
                          <IconButton
                            size="small"
                            color="error"
                            aria-label={`Xóa ${label}`}
                            onClick={() => handleRemoveCccdSide(side)}
                            disabled={scanningCccd !== null}
                          >
                            <DeleteOutlined fontSize="small" />
                          </IconButton>
                        </Stack>
                      ) : (
                        <Button
                          component="label"
                          htmlFor={inputId}
                          size="small"
                          fullWidth
                          startIcon={<BadgeOutlined sx={{ fontSize: 17, flexShrink: 0 }} />}
                          disabled={scanningCccd !== null}
                          sx={{
                            minWidth: 0,
                            px: 1.25,
                            py: 0.9,
                            textTransform: 'none',
                            fontWeight: 600,
                            fontSize: '13px',
                            lineHeight: 1.3,
                            whiteSpace: 'normal',
                            textAlign: 'center',
                            color: '#087E8B',
                            justifyContent: 'center',
                          }}
                        >
                          {shortLabel}
                          <input
                            id={inputId}
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            disabled={scanningCccd !== null}
                            onChange={(e) => void handleCccdScan(side, e)}
                            style={{ display: 'none' }}
                          />
                        </Button>
                      )}
                    </Box>
                  ))}
                </Box>

                {cccdScanNotice && (
                  <Alert severity={cccdScanNotice.severity} sx={{ borderRadius: 1.5, py: 0.25, fontSize: '12.5px' }}>
                    {cccdScanNotice.text}
                  </Alert>
                )}
              </Stack>
            </Paper>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
              <TextField
                label="Số CCCD / Hộ chiếu *"
                placeholder="001098012345"
                value={citizenId}
                onChange={(e) => setCitizenId(e.target.value)}
                fullWidth
                sx={authInputSx}
              />
              <TextField
                label="Số Giấy phép / Bằng lái UAV *"
                placeholder="VD: DC-2026-0012845"
                value={pilotLicenseNumber}
                onChange={(e) => setPilotLicenseNumber(e.target.value)}
                fullWidth
                sx={authInputSx}
              />
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
              <FormControl fullWidth sx={authInputSx}>
                <InputLabel id="pilot-license-class-label">Hạng bằng lái UAV *</InputLabel>
                <Select
                  labelId="pilot-license-class-label"
                  label="Hạng bằng lái UAV *"
                  value={pilotLicenseClass}
                  onChange={(event) => setPilotLicenseClass(event.target.value)}
                  disabled={licenseClassesQuery.isLoading || licenseClassesQuery.isError}
                >
                  <MenuItem value=""><em>Chọn hạng bằng lái</em></MenuItem>
                  {licenseClassesQuery.data?.map((licenseClass) => (
                    <MenuItem key={licenseClass.id} value={licenseClass.name}>
                      {licenseClass.name}
                    </MenuItem>
                  ))}
                </Select>
                {licenseClassesQuery.isLoading && <CircularProgress size={16} sx={{ position: 'absolute', right: 36, top: 18 }} />}
              </FormControl>
              <TextField
                type="date"
                label="Ngày hết hạn bằng lái"
                slotProps={{ inputLabel: { shrink: true } }}
                value={pilotLicenseExpiresAt}
                onChange={(e) => setPilotLicenseExpiresAt(e.target.value)}
                fullWidth
                sx={authInputSx}
              />
            </Box>

            <TextField
              label="Địa chỉ thường trú / Khu vực hoạt động"
              placeholder="Quận Cầu Giấy, Hà Nội"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              fullWidth
              sx={authInputSx}
            />

            {/* BẰNG CHỨNG BẰNG LÁI VÀ CHỨNG CHỈ */}
            <Paper
              variant="outlined"
              sx={{
                p: 2,
                borderRadius: '8px',
                bgcolor: licenseScanFileKey ? '#F0FDF4' : '#F8FBFA',
                borderColor: licenseScanFileKey ? '#86EFAC' : '#D6E4E0',
                borderStyle: licenseScanFileKey ? 'solid' : 'dashed',
              }}
            >
              {!selectedFile ? (
                <Stack spacing={1.5} sx={{ py: 0.5 }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                    <Typography sx={{ fontWeight: 700, fontSize: '14px', color: '#173B36' }}>
                      Tải lên Hồ sơ &amp; Bằng chứng giấy tờ *
                    </Typography>

                    <Tooltip title="Xem hướng dẫn chi tiết về hồ sơ cần nộp" arrow>
                      <IconButton
                        size="small"
                        onClick={() => setHelpGuideOpen(true)}
                        sx={{
                          color: '#087E8B',
                          p: 0.5,
                          '&:hover': { bgcolor: 'rgba(8, 126, 139, 0.08)' },
                        }}
                        aria-label="Hướng dẫn chuẩn bị hồ sơ"
                      >
                        <HelpOutlineRounded sx={{ fontSize: 20 }} />
                      </IconButton>
                    </Tooltip>
                  </Stack>

                  {/* Clean, styled custom button using label wrapper */}
                  <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', pt: 0.5 }}>
                    <Box
                      component="label"
                      htmlFor="pilot-license-file-input"
                      sx={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        px: 2.5,
                        py: 1,
                        bgcolor: '#087E8B',
                        color: '#FFFFFF',
                        borderRadius: '6px',
                        fontSize: '13.5px',
                        fontWeight: 600,
                        cursor: uploadingScan ? 'not-allowed' : 'pointer',
                        transition: 'background-color 0.2s ease',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                        '&:hover': {
                          bgcolor: '#066B70',
                        },
                      }}
                    >
                      {uploadingScan ? 'Đang tải lên MinIO…' : 'Chọn tệp tải lên'}
                      <input
                        id="pilot-license-file-input"
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                        disabled={uploadingScan}
                        onChange={(e) => void handleFileChange(e)}
                        style={{ display: 'none' }}
                      />
                    </Box>

                    {uploadingScan ? (
                      <CircularProgress size={20} sx={{ color: '#087E8B' }} />
                    ) : (
                      <Typography sx={{ fontSize: '12.5px', color: '#64748B' }}>
                        Chưa có tệp nào được chọn
                      </Typography>
                    )}
                  </Stack>

                  <Typography sx={{ fontSize: '11.5px', color: '#64748B' }}>
                    Hỗ trợ định dạng PDF, JPG, PNG hoặc WEBP (tối đa 50MB). Bấm vào dấu chấm hỏi (?) ở góc phải để xem tài liệu cần nộp.
                  </Typography>
                </Stack>
              ) : (
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                  <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', overflow: 'hidden' }}>
                    <InsertDriveFileOutlined sx={{ color: '#16A34A', fontSize: 26 }} />
                    <Box sx={{ overflow: 'hidden' }}>
                      <Typography
                        sx={{
                          fontSize: '13px',
                          fontWeight: 600,
                          color: '#15803D',
                          whiteSpace: 'nowrap',
                          textOverflow: 'ellipsis',
                          overflow: 'hidden',
                        }}
                      >
                        {selectedFile.name}
                      </Typography>
                      <Typography sx={{ fontSize: '11px', color: '#65A30D' }}>
                        {(selectedFile.size / 1024 / 1024).toFixed(2)} MB • Đã tải lên MinIO an toàn
                      </Typography>
                    </Box>
                  </Stack>
                  <IconButton
                    size="small"
                    color="error"
                    onClick={handleRemoveFile}
                    title="Xóa tệp và chọn lại"
                  >
                    <DeleteOutlined fontSize="small" />
                  </IconButton>
                </Stack>
              )}
            </Paper>

            {licenseClassesQuery.isError && (
              <Alert severity="error" sx={{ borderRadius: 2, py: 0.5 }}>
                Không thể tải danh mục hạng bằng lái. Vui lòng tải lại trang.
              </Alert>
            )}
            {errorMessage && (
              <Alert severity="error" sx={{ borderRadius: 2, py: 0.5 }}>
                {errorMessage}
              </Alert>
            )}

            <Stack direction="row" spacing={1.5}>
              <Button
                type="button"
                variant="outlined"
                startIcon={<ArrowBackRounded />}
                onClick={() => {
                  setErrorMessage(null);
                  setActiveStep(0);
                }}
                sx={{
                  minHeight: 44,
                  borderRadius: '8px',
                  borderColor: '#96BDB5',
                  color: '#173B36',
                  textTransform: 'none',
                  fontWeight: 600,
                }}
              >
                Quay lại
              </Button>
              <Button
                type="button"
                variant="contained"
                endIcon={sendingOtp ? <CircularProgress size={16} color="inherit" /> : <VerifiedUserOutlined />}
                disabled={
                  sendingOtp ||
                  uploadingScan ||
                  scanningCccd !== null ||
                  licenseClassesQuery.isLoading ||
                  licenseClassesQuery.isError
                }
                onClick={() => void handleProceedToOtp()}
                sx={{
                  flex: 1,
                  minHeight: 44,
                  borderRadius: '8px',
                  bgcolor: '#087E8B',
                  fontSize: '14.5px',
                  fontWeight: 600,
                  textTransform: 'none',
                  '&:hover': { bgcolor: '#066B70' },
                }}
              >
                {sendingOtp ? 'Đang gửi mã OTP…' : 'Tiếp tục'}
              </Button>
            </Stack>
          </Stack>
        )}

        {/* ===================== STEP 2: XÁC THỰC OTP & NỘP HỒ SƠ ===================== */}
        {activeStep === 2 && (
          <Stack spacing={2}>
            <Paper
              variant="outlined"
              sx={{
                p: 2,
                borderRadius: '10px',
                bgcolor: '#F8FBFA',
                borderColor: '#D6E4E0',
              }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
                <EmailOutlined sx={{ color: '#087E8B', fontSize: 20 }} />
                <Typography sx={{ fontWeight: 700, fontSize: '14px', color: '#173B36' }}>
                  Xác thực danh tính &amp; Nộp hồ sơ chờ Manager duyệt
                </Typography>
              </Stack>
              <Typography sx={{ fontSize: '12.5px', color: '#4B6B64', mb: 1 }}>
                Mã OTP đã được gửi đến địa chỉ <strong>{email}</strong>. Vui lòng nhập mã để hoàn tất gửi đơn đăng ký đối tác phi công.
              </Typography>
            </Paper>

            <TextField
              autoFocus
              label="Nhập mã OTP (6 chữ số)"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              slotProps={{
                htmlInput: {
                  maxLength: 6,
                  style: {
                    textAlign: 'center',
                    letterSpacing: '8px',
                    fontSize: '22px',
                    fontWeight: 'bold',
                  },
                },
              }}
              fullWidth
              required
              sx={authInputSx}
            />

            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="caption" color="text.secondary">
                {countdown > 0 ? `Gửi lại mã sau ${countdown}s` : 'Bạn chưa nhận được mã?'}
              </Typography>
              <Button
                size="small"
                disabled={countdown > 0 || sendingOtp}
                onClick={() => void handleResendOtp()}
                sx={{ textTransform: 'none', fontWeight: 600, color: '#087E8B' }}
              >
                Gửi lại mã OTP
              </Button>
            </Box>

            {errorMessage && (
              <Alert severity="error" sx={{ borderRadius: 2, py: 0.5 }}>
                {errorMessage}
              </Alert>
            )}

            <Stack direction="row" spacing={1.5}>
              <Button
                type="button"
                variant="outlined"
                startIcon={<ArrowBackRounded />}
                onClick={() => {
                  setErrorMessage(null);
                  setActiveStep(1);
                }}
                disabled={submittingApplication}
                sx={{
                  minHeight: 44,
                  borderRadius: '8px',
                  borderColor: '#96BDB5',
                  color: '#173B36',
                  textTransform: 'none',
                  fontWeight: 600,
                }}
              >
                Quay lại
              </Button>
              <Button
                type="button"
                variant="contained"
                startIcon={submittingApplication ? <CircularProgress size={16} color="inherit" /> : <CheckCircleRounded />}
                disabled={otpCode.length !== 6 || submittingApplication}
                onClick={() => void handleSubmitApplication()}
                sx={{
                  flex: 1,
                  minHeight: 44,
                  borderRadius: '8px',
                  bgcolor: '#087E8B',
                  fontSize: '14.5px',
                  fontWeight: 600,
                  textTransform: 'none',
                  '&:hover': { bgcolor: '#066B70' },
                }}
              >
                {submittingApplication ? 'Đang gửi hồ sơ…' : 'Xác thực & Nộp hồ sơ xét duyệt'}
              </Button>
            </Stack>
          </Stack>
        )}
      </Stack>

      {/* POPUP HƯỚNG DẪN CHUẨN BỊ HỒ SƠ */}
      <Dialog
        open={helpGuideOpen}
        onClose={() => setHelpGuideOpen(false)}
        maxWidth="sm"
        fullWidth
        slotProps={{
          paper: {
            sx: {
              borderRadius: '12px',
              p: 1,
            },
          },
        }}
      >
        <DialogTitle sx={{ m: 0, p: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="h6" sx={{ fontWeight: 700, color: '#173B36', fontSize: '16px' }}>
            Hướng dẫn chuẩn bị Hồ sơ &amp; Bằng chứng giấy tờ
          </Typography>
          <IconButton
            aria-label="Đóng"
            onClick={() => setHelpGuideOpen(false)}
            sx={{ color: '#64748B' }}
            size="small"
          >
            <CloseRounded />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers sx={{ p: 2.5 }}>
          <Stack spacing={2}>
            <Box>
              <Typography sx={{ fontWeight: 700, fontSize: '13.5px', color: '#0F766E', mb: 0.75 }}>
                1. Giấy phép điều khiển UAV (Bắt buộc)
              </Typography>
              <Typography sx={{ fontSize: '13px', color: '#334155', lineHeight: 1.6 }}>
                • Chụp rõ nét cả <strong>mặt trước</strong> và <strong>mặt sau</strong> của Giấy phép điều khiển phương tiện bay do cơ quan có thẩm quyền của Nhà nước Việt Nam cấp.<br />
                • Đảm bảo thấy rõ: Số giấy phép (VD: <em>DC-YYYY-XXXXXXX</em>), Hạng bằng (Hạng A hoặc Hạng B), ngày cấp và ngày hết hạn.<br />
                • Ảnh chụp không bị lóa sáng, mất góc hoặc nhòe mờ thông tin.
              </Typography>
            </Box>

            <Box>
              <Typography sx={{ fontWeight: 700, fontSize: '13.5px', color: '#0F766E', mb: 0.75 }}>
                2. Căn cước công dân / Hộ chiếu (Bắt buộc)
              </Typography>
              <Typography sx={{ fontSize: '13px', color: '#334155', lineHeight: 1.6 }}>
                • Chụp ảnh CCCD 2 mặt hoặc trang thông tin Hộ chiếu còn hiệu lực để Manager đối chiếu trùng khớp họ tên, ngày sinh và số định danh cá nhân với giấy phép bay.
              </Typography>
            </Box>

            <Box>
              <Typography sx={{ fontWeight: 700, fontSize: '13.5px', color: '#0F766E', mb: 0.75 }}>
                3. Định dạng và Dung lượng tệp
              </Typography>
              <Typography sx={{ fontSize: '13px', color: '#334155', lineHeight: 1.6 }}>
                • Hỗ trợ định dạng: <strong>PDF, JPG, PNG, WEBP</strong>.<br />
                • Dung lượng tối đa: <strong>50MB</strong>.<br />
                • <strong>Khuyên dùng:</strong> Quét (scan) hoặc gộp toàn bộ ảnh CCCD và Giấy phép bay thành <strong>1 file PDF</strong> nhiều trang để nộp nhanh chóng và lưu trữ đẹp nhất.
              </Typography>
            </Box>
          </Stack>
        </DialogContent>

        <DialogActions sx={{ p: 2 }}>
          <Button
            onClick={() => setHelpGuideOpen(false)}
            variant="contained"
            sx={{
              borderRadius: '6px',
              bgcolor: '#087E8B',
              textTransform: 'none',
              fontWeight: 600,
              px: 3,
              '&:hover': { bgcolor: '#066B70' },
            }}
          >
            Đã hiểu
          </Button>
        </DialogActions>
      </Dialog>
    </AuthPageLayout>
  );
}
