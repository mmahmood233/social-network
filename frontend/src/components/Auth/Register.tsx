import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../../services/api';
import '../../index.css';

const Register: React.FC = () => {
    const [formData, setFormData] = useState({
        firstname: '',           
        lastname: '',           
        email: '',
        password: '',
        date_of_birth: '',      
        nickname: '',
        about_me: ''           
    });
    const [avatarFile, setAvatarFile] = useState<File | null>(null);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const navigate = useNavigate();

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            // List of allowed image formats
            const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'];
            
            if (!allowedTypes.includes(file.type)) {
                setError('Please upload an image file (JPG, JPEG, PNG, or GIF)');
                e.target.value = ''; // Clear the file input
                return;
            }
            
            setAvatarFile(file);
            setError(''); // Clear any existing errors
        }
    };
    

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const submitData = new FormData();

        // Add all form fields to FormData with correct field names
        Object.keys(formData).forEach(key => {
            submitData.append(key, formData[key as keyof typeof formData]);
        });

        // Add avatar file if selected
        if (avatarFile) {
            submitData.append('avatar', avatarFile);
        }

        try {
            const response = await api.post('/register', submitData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });

            if (response.data.success) {
                setSuccess(true);
                setTimeout(() => navigate('/login'), 2000);
            } else {
                setError(response.data.error || 'Registration failed.');
            }
        } catch (err) {
            setError('An error occurred. Please try again.');
        }
        };

    return (
        <div className="auth-container">
            <div className="auth-card">
                <h1>Create Account</h1>
                {success ? (
                    <div className="success-message">
                        Registration successful! Redirecting to login...
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="auth-form">
                        <div className="form-row">
                            <input
                                type="text"
                                name="firstname"
                                placeholder="First Name"
                                value={formData.firstname}
                                onChange={handleChange}
                                required
                            />
                            <input
                                type="text"
                                name="lastname"
                                placeholder="Last Name"
                                value={formData.lastname}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <input
                            type="email"
                            name="email"
                            placeholder="Email"
                            value={formData.email}
                            onChange={handleChange}
                            required
                        />

                        <input
                            type="password"
                            name="password"
                            placeholder="Password"
                            value={formData.password}
                            onChange={handleChange}
                            required
                        />

                        <input
                            type="date"
                            name="date_of_birth"
                            value={formData.date_of_birth}
                            onChange={handleChange}
                            required
                        />

                        <input
                            type="text"
                            name="nickname"
                            placeholder="Nickname (Optional)"
                            value={formData.nickname}
                            onChange={handleChange}
                        />

                        <input
                            type="file"
                            name="avatar"
                            accept="image/*"
                            onChange={handleFileChange}
                            className="file-input"
                        />

                        <textarea
                            name="about_me"
                            placeholder="About Me (Optional)"
                            value={formData.about_me}
                            onChange={handleChange}
                            className="about-me-input"
                        />

                        {error && <div className="error-message">{error}</div>}
                        <button type="submit" className="auth-button">Register</button>
                    </form>
                )}
                <div className="auth-footer">
                    <p>Already have an account? <Link to="/login">Sign In</Link></p>
                </div>
            </div>
        </div>
    );
};

export default Register;
